# Hosting on AWS

Owner: the collaborator. The event's AWS rules are binding and live in [`CLAUDE.md`](../../../CLAUDE.md) (region, `team18-` prefix, small instances, wiped accounts). Stack overview: [architecture](../architecture/README.md).

## Setup
- **EC2 `t3.medium`** (2 vCPU, 4 GB), Ubuntu 24.04, 30 GB gp3, Elastic IP, region `eu-west-1`. Name it with the prefix (for example `team18-app`); the same for the security group, IAM role and S3 bucket.
- **Security group:** 80 and 443 open to the world; 22 restricted to team addresses.
- **HTTPS without a domain:** Caddy serves `<elastic-ip-with-dashes>.sslip.io` and gets a Let's Encrypt certificate on its own. On `/api/*` set `flush_interval -1` so SSE events reach the browser unbuffered.
- **Compose services:** `caddy`, `app`, `db` (Postgres 16 with a named volume), all `restart: unless-stopped`.
- **Secrets:** `.env` (AWS keys, `DATABASE_URL`) exists only on the host, `chmod 600`, never in git. The app uses its own S3 and Bedrock access; no keys in `VITE_*`.
- **Why not RDS, ECR, CDK, Lambda:** RDS may be denied by IAM or cost time in the VPC; the rest adds steps with no demo gain. RDS PostgreSQL stays allowed by the event rules if we ever need it.

## Deploy
A short SSH script, runnable by hand: `git pull --ff-only && docker compose up -d --build app`. Before a risky merge, tag the running image (`vitruvian:demo-safe`) so it can be restored in one command. Never run `docker compose down -v` on the host: it deletes the database volume.

**Freeze (proposed, the collaborator to confirm):** automatic deploys stop at 09:00 Sunday (one hour before the deadline); the last known-good image is tagged then.

## Done-check for Phase 0
`https://<ip>.sslip.io/api/health` returns 200 from outside the team network, over a valid certificate, with an SSE test route streaming without buffering.

## Open questions
- Programmatic keys: answered, a key exists in `.env` ([phase 0](../../phases/phase-0-foundation/README.md)). Still open: whether the team may create an EC2 instance, Elastic IP, security group and instance profile (check before the Reply desk closes at 20:00).
- Which repo deploys: the source of truth is `gonnzalofr/hackaTUM-reply` and `.github/workflows/` is Gonzalo's. Manual script first, a GitHub Actions deploy only if Gonzalo adds it.
- Is the instance type, Elastic IP and security group creation allowed by the team's IAM rules? Check before 20:00 Saturday while the Reply desk is open.
- Backups: none planned; the demo course must be rebuildable from a seed script (task in [phase 1](../../phases/phase-1-lanes/README.md)). Accounts are wiped after the event.
- S3 for PDFs, or the volume fallback: decided by whether bucket IAM works on the first try.
