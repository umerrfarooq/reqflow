## Importing the Grafana Dashboard

1. Open Grafana (live cluster `http://3.24.178.221:30030` or local compose `http://localhost:3001`).
2. Go to **Dashboards → New → Import**.
3. Upload `monitoring/grafana-dashboard.json`.
4. Select your **Prometheus** and **Loki** datasources when prompted (the JSON uses datasource variables instead of hardcoded UIDs) and click **Import**.
## Manual One-Time Cluster Manifests (HPA & PDB)

The CI/CD `deploy` job only applies `namespace.yaml`, `configmap.yaml`, `reqflow-secret`, `deployment.yaml`, and `service.yaml`.
Apply `k8s/hpa.yaml` and `k8s/pdb.yaml` once manually from a machine with cluster access:

```bash
kubectl apply -f k8s/hpa.yaml -f k8s/pdb.yaml
```
# ReqFlow Deployment Runbook

## 1. How a Deployment Happens

1. A commit is pushed or merged into `main`.
2. GitHub Actions (`.github/workflows/cicd.yml`) runs three sequential jobs:
   - **`test`**: Installs dependencies (`src/`), runs `npm run lint` and `npm test`.
   - **`build-scan-push`**: Builds `docker/Dockerfile`, runs Trivy (`CRITICAL`, `ignore-unfixed: true`), and pushes `ghcr.io/<owner>/reqflow:latest` and `:<7-char-sha>` to GHCR.
   - **`deploy`**: Decodes `KUBE_CONFIG`, injects `SUPABASE_URL` into `k8s/configmap.yaml` and the SHA image tag into `k8s/deployment.yaml`, applies `namespace.yaml`, `configmap.yaml`, `reqflow-secret`, `deployment.yaml`, and `service.yaml`, then waits up to `120s` for `kubectl -n reqflow rollout status deployment/reqflow`.
3. Kubernetes performs a zero-downtime `RollingUpdate` (`replicas: 2`, `maxUnavailable: 0`, `maxSurge: 1`), waiting for `/health` readiness probes before routing traffic.

---

## 2. Where Secrets Live

- **GitHub Actions Repository Secrets** (never committed to Git):
  - `KUBE_CONFIG`: Base64-encoded kubeconfig for the EC2 K3s cluster.
  - `SUPABASE_URL`: Injected into `k8s/configmap.yaml` (`reqflow-config`) during deploy.
  - `SUPABASE_ANON_KEY`: Applied to Kubernetes Secret `reqflow-secret` in namespace `reqflow`.
  - `GITHUB_TOKEN`: Automatically provided by GitHub Actions for GHCR push (`packages: write`).
- **Local Development**: Stored in `.env` (git-ignored; created from `.env.example`).

---

## 3. Verifying a Live Deployment

Check the `/health` and `/api/version` endpoints on the NodePort service:

```bash
curl -s http://3.24.178.221:30080/health
# Expected: {"status":"ok","version":"v1.0.3 - Live Change Verified"}

curl -s http://3.24.178.221:30080/api/version
```

Check pod and rollout state on the cluster:

```bash
kubectl -n reqflow get pods -l app=reqflow
kubectl -n reqflow rollout status deployment/reqflow
```

---

## 4. Rolling Back a Bad Deployment

If a release introduces errors or fails health checks, roll back to the previous ReplicaSet:

```bash
# View rollout history
kubectl -n reqflow rollout history deployment/reqflow

# Roll back to the previous revision
kubectl -n reqflow rollout undo deployment/reqflow

# Watch pods stabilize and verify /health
kubectl -n reqflow rollout status deployment/reqflow --timeout=120s
curl -s http://3.24.178.221:30080/health
```

---

## 5. Triggering the Alert Test (`ReqFlowHigh5xxRate`)

`monitoring/alert-rules.yaml` fires `ReqFlowHigh5xxRate` when the 5xx ratio exceeds `5%` over 2 minutes (`for: 2m`).

1. Send repeated requests to `/simulate-error` (which returns HTTP `500` and increments `http_requests_total{status="500"}`):

   ```bash
   for i in $(seq 1 30); do
     curl -s -o /dev/null -w "%{http_code}\n" http://3.24.178.221:30080/simulate-error
     sleep 2
   done
   ```

2. Verify `/metrics` shows `status="500"` incrementing:

   ```bash
   curl -s http://3.24.178.221:30080/metrics | grep http_requests_total
   ```

3. Open Grafana (`http://3.24.178.221:30030`) or Prometheus Alerts to observe `ReqFlowHigh5xxRate` transition from `Pending` to `Firing`.
