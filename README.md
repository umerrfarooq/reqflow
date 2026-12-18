# ReqFlow — DevOps MVP (Phase 2)

ReqFlow is a requirements management web application deployed on a lightweight Kubernetes cluster (**K3s**) running on **AWS EC2**, complete with automated **CI/CD**, **Prometheus** metrics, **Loki** log aggregation, **Grafana** observability dashboards, and automated alerting.

---

## Live Services

| Service | URL | Description |
| :--- | :--- | :--- |
| **ReqFlow Application** | `http://3.24.178.221:30080` | Live web app for capturing and tracking requirements |
| **Grafana Dashboard** | `http://3.24.178.221:30030` | Monitoring dashboard (`ReqFlow Observability Dashboard`) |

---

## Project Description & Tech Stack

ReqFlow helps software teams organize projects, manage functional (FR) and non-functional (NFR) requirements with priority and status tracking, and generate IEEE-830 Software Requirements Specification (SRS) documents in PDF, Word (`.docx`), and Markdown formats.

- **Backend**: Node.js 20, Express (`^4.19.2`), `prom-client` (`^15.1.3`)
- **Frontend**: Vanilla HTML/CSS/JS, `@supabase/supabase-js` (UMD), `jsPDF` (PDF export)
- **Database & Auth**: Supabase (PostgreSQL + Auth + Row-Level Security)
- **Containerization**: Docker (multi-stage `node:20-alpine` build, non-root `node` user) & Docker Compose
- **Orchestration**: Kubernetes (K3s on AWS EC2, 2 replicas, RollingUpdate, NodePort `:30080`)
- **CI/CD**: GitHub Actions (lint, `node:test`, Docker build, Trivy CRITICAL scan, GHCR push, `kubectl` deploy)
- **Observability**: Prometheus (`ServiceMonitor` + `PrometheusRule`), Loki + Promtail, Alertmanager, Grafana

---

## Architecture Overview

```text
Developer Push (main branch)
        │
        ▼
  GitHub Actions (CI/CD)
  ├─ Branch Protection & Secrets
  ├─ Build & Push Docker Image (GHCR)
  └─ Deploy to AWS EC2 (K3s)
        │
        ▼
  AWS EC2 (3.24.178.221) — K3s Cluster
  ├─ Namespace: reqflow
  │   └─ ReqFlow App Pods (2 replicas) ──► NodePort :30080
  └─ Namespace: monitoring
      ├─ Prometheus (Metrics scraping & `up` checks)
      ├─ Loki (Live container log aggregation)
      ├─ Alertmanager (Alert routing)
      └─ Grafana (Dashboard & Alerts) ──► NodePort :30030
```

---

## Local Setup

### 1. Environment Configuration
Copy the example environment file and fill in your Supabase project credentials:

```bash
cp .env.example .env
```

### 2. Run with Docker Compose

```bash
docker compose up --build
```

The application will be available at `http://localhost:3000`.

### 3. Run Locally with Node.js (without Docker)

```bash
cd src
npm install
npm test
npm run lint
npm start
```

---

## Environment Variables

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3000` | HTTP port the Express server listens on |
| `SUPABASE_URL` | Yes | `""` | Supabase project URL injected into `/config.js` |
| `SUPABASE_ANON_KEY` | Yes | `""` | Supabase anonymous/publishable key injected into `/config.js` |

---

## API & Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Serves the static frontend (`src/public/index.html`) |
| `GET` | `/health` | Health check returning `{ status: "ok", version }` |
| `GET` | `/api/version` | Returns `{ version }` from `src/version.js` |
| `GET` | `/api/info` | Returns `{ version, hostname, uptimeSeconds, nodeVersion }` *(added in `feat/server-hardening`)* |
| `GET` | `/metrics` | Prometheus metrics (`http_requests_total`, `http_request_duration_seconds`, default Node metrics) |
| `GET` | `/config.js` | Runtime browser config (`window.APP_CONFIG = { SUPABASE_URL, SUPABASE_ANON_KEY }`) |
| `GET` | `/simulate-error` | Returns HTTP `500` JSON for alert rule testing |

---

## CI/CD Pipeline Stages

Defined in `.github/workflows/cicd.yml`:

1. **`test`** (runs on `push` and `pull_request` to `main`): Checks out code, sets up Node.js 20, installs dependencies, runs `npm run lint` and `npm test`.
2. **`build-scan-push`** (runs on `push` to `main` after `test`): Builds the Docker image locally, scans it with Trivy (`CRITICAL` severity, `ignore-unfixed: true`, fails on findings), and pushes `:latest` and `:<sha>` tags to `ghcr.io`.
3. **`deploy`** (runs on `push` to `main` after `build-scan-push`): Decodes `KUBE_CONFIG`, substitutes `SUPABASE_URL` and the new image SHA into `k8s/` manifests, applies `namespace`, `configmap`, `reqflow-secret`, `deployment`, and `service`, and waits for `kubectl -n reqflow rollout status`.

---

## Kubernetes & Monitoring Overview

- **Kubernetes (`k8s/`)**:
  - `namespace.yaml`: Isolates workloads in the `reqflow` namespace.
  - `configmap.yaml` & `secret.example.yaml`: Injects `PORT`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` into pods.
  - `deployment.yaml`: Runs 2 replicas with `RollingUpdate` (`maxUnavailable: 0`, `maxSurge: 1`), readiness/liveness probes on `/health`, and CPU/memory requests & limits.
  - `service.yaml`: Exposes port `80` externally on `NodePort` `30080`.
- **Monitoring (`monitoring/`)**:
  - `servicemonitor.yaml`: Instructs Prometheus (`release: kube-prometheus-stack`) to scrape `/metrics` every `15s`.
  - `alert-rules.yaml`: Defines `PrometheusRule` alerts (including `ReqFlowHigh5xxRate` when 5xx rate exceeds 5% for 2 minutes).

---

## Repository Structure

```text
reqflow/
├── .github/workflows/cicd.yml   # GitHub Actions CI/CD pipeline
├── docker/Dockerfile            # Multi-stage Node 20 Alpine image
├── docker-compose.yml           # Local container setup
├── docs/                        # Deployment runbook & demo checklist
├── k8s/                         # Kubernetes manifests (Namespace, ConfigMap, Deployment, Service)
├── monitoring/                  # Prometheus ServiceMonitor & Alerting rules
├── src/
│   ├── public/                  # Static frontend (HTML, CSS, JS, SRS export)
│   ├── test/                    # Node built-in test runner suite (node:test)
│   ├── package.json
│   ├── server.js                # Express server & Prometheus instrumentation
│   └── version.js               # App version string for live CI/CD verification
└── supabase/schema.sql          # Initial database schema
```

---

## Team Contributions

| Team Member | Role / Area | Key Contributions |
| :--- | :--- | :--- |
| **Member 1 (Umer Farooq)** | Core App, AWS K3s & Base CI/CD | Initial Express/Supabase app, SRS export, K3s cluster setup, base GitHub Actions pipeline |
| **Member 2 (Team Member)** | Features, Hardening & Observability | *Placeholder — add branch/PR links and summary of contributions* |

---

## Troubleshooting

- **App shows "Supabase is not configured"**: Ensure `.env` exists locally (copied from `.env.example`) or that `reqflow-config` and `reqflow-secret` are populated in the cluster.
- **`npm run lint` fails on Windows**: `package.json` uses single-quoted `--rule` flags for Linux bash. Run `eslint` without single quotes locally, or use WSL/Git Bash.
- **Port `3000` already in use**: Set `PORT=3001` in `.env` or stop the conflicting process.
- **Deployment rollout hangs**: Check pod events and logs with `kubectl -n reqflow describe pods` and `kubectl -n reqflow logs -l app=reqflow`.
