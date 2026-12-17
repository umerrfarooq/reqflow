# ReqFlow
Requirements tracker (CRUD) — Node/Express + Supabase, with Docker, Kubernetes, GitHub Actions, Prometheus/Grafana/Loki.

## Run locally
1. Supabase SQL Editor mein `supabase/schema.sql` run karein.
2. `cp .env.example .env` aur Supabase URL + anon key bharein.
3. `docker compose up --build` -> http://localhost:3000

## Endpoints
`GET /health` · `GET /api/version` · `GET /metrics` · `GET /simulate-error` (500, alert testing)

## Architecture
GitHub -> Actions (lint, test, build, Trivy, push) -> ghcr.io -> Kubernetes (reqflow ns) -> Prometheus/Loki -> Grafana

## Team contributions
(add names + tasks)
