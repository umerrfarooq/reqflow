# ReqFlow — DevOps MVP (Phase 2)

ReqFlow is a requirements management web application deployed on a lightweight Kubernetes cluster (**K3s**) running on **AWS EC2**, complete with automated **CI/CD**, **Prometheus** metrics, **Loki** log aggregation, **Grafana** observability dashboards, and automated alerting.

---

## Live Services

| Service | URL | Description |
| :--- | :--- | :--- |
| **ReqFlow Application** | `http://3.24.178.221:30080` | Live web app for capturing and tracking requirements |
| **Grafana Dashboard** | `http://3.24.178.221:30030` | Monitoring dashboard (`ReqFlow Observability Dashboard`) |

---

## Architecture Overview

```text
Developer Push (main branch)
        │
        ▼
  GitHub Actions (CI/CD)
  ├─ Branch Protection & Secrets
  ├─ Build & Push Docker Image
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