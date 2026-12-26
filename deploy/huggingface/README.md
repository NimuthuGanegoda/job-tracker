---
title: JobTrack API
emoji: 📋
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# JobTrack API

Express + Prisma backend for the JobTrack frontend. This Space only holds the two
files Hugging Face needs: `Dockerfile` and this `README.md`. The image clones
[NimuthuGanegoda/job-tracker](https://github.com/NimuthuGanegoda/job-tracker) at
build time, so the code stays in one place.

Secrets to add under **Settings → Variables and secrets**:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon direct connection string, ending in `?sslmode=require` |
| `JWT_SECRET` | random 48-byte hex string |
| `FRONTEND_URL` | `https://nimuthuganegoda.github.io` (origin only) |
| `GOOGLE_CLIENT_ID` | optional |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary dashboard |

Health check: `https://<user>-<space-name>.hf.space/api/health`

Free Spaces sleep after 48 hours without traffic; the repository's
`keep-alive.yml` workflow keeps it awake if you set the `API_HEALTH_URL` variable.
