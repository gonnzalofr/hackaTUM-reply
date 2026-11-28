/**
 * Where uploaded files live: S3 when `S3_BUCKET` is set, otherwise the local volume `UPLOAD_DIR`
 * (docker compose mounts it at /data/uploads). Keys are slash-separated and never leave the root.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import type { S3Client } from '@aws-sdk/client-s3'
import { env } from '../env'

export interface BlobStore {
  put(key: string, bytes: Uint8Array): Promise<void>
  get(key: string): Promise<Uint8Array>
}

export interface BlobStoreConfig {
  s3Bucket?: string
  uploadDir?: string
  awsRegion?: string
}

export function createLocalBlobStore(uploadDir: string): BlobStore {
  const root = resolve(uploadDir)
  const locate = (key: string): string => {
    const file = resolve(root, key)
    if (!file.startsWith(root + sep)) throw new Error(`blob key escapes the upload directory: ${key}`)
    return file
  }
  return {
    async put(key, bytes) {
      const file = locate(key)
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, bytes)
    },
    async get(key) {
      return new Uint8Array(await readFile(locate(key)))
    },
  }
}

export function createS3BlobStore(bucket: string, region: string): BlobStore {
  // Lazy: the AWS SDK is loaded on first use, never by tests or by the local fallback.
  let cached: Promise<S3Client> | undefined
  const client = () =>
    (cached ??= import('@aws-sdk/client-s3').then(({ S3Client: Client }) => new Client({ region })))
  return {
    async put(key, bytes) {
      const { PutObjectCommand } = await import('@aws-sdk/client-s3')
      await (await client()).send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes }))
    },
    async get(key) {
      const { GetObjectCommand } = await import('@aws-sdk/client-s3')
      const out = await (await client()).send(new GetObjectCommand({ Bucket: bucket, Key: key }))
      if (!out.Body) throw new Error(`empty S3 object: ${key}`)
      return out.Body.transformToByteArray()
    },
  }
}

/** S3 when a bucket is configured, the local volume otherwise. Defaults come from the server env. */
export function createBlobStore(config: BlobStoreConfig = {}): BlobStore {
  const bucket = config.s3Bucket ?? env.s3Bucket
  if (bucket) return createS3BlobStore(bucket, config.awsRegion ?? env.awsRegion)
  return createLocalBlobStore(config.uploadDir ?? env.uploadDir)
}
