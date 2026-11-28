/** The scene catalog the visual mode shows from: `public/visuals/manifest.json` (Gonzalo's visual track), read once. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { SceneCatalog } from '../../../../shared/modes/visual'

export interface CatalogAsset {
  id: string
  title: string
  shortTitle?: string
  interactiveLab: string
  summary?: string
  keyFormula?: string
  chapters: Array<{ id: string; title?: string; formula?: string; note?: string }>
}
export interface FullSceneCatalog extends SceneCatalog {
  assets: CatalogAsset[]
}

const MANIFEST_PATH = fileURLToPath(new URL('../../../../public/visuals/manifest.json', import.meta.url))
let cached: FullSceneCatalog | null = null

export function loadSceneCatalog(): FullSceneCatalog {
  if (!cached) cached = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as FullSceneCatalog
  return cached
}

/** One catalog entry as the model reads it. */
export function describeAsset(a: CatalogAsset): string {
  const chapters = a.chapters.map((c) => `${c.id}${c.title ? ` (${c.title})` : ''}`).join(', ')
  return `- ${a.id} (lab: ${a.interactiveLab}): ${a.title}${a.summary ? `. ${a.summary}` : ''}${a.keyFormula ? ` Key formula: ${a.keyFormula}.` : ''} Chapters: ${chapters}.`
}
