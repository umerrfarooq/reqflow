# ReqFlow Live Demo Checklist (3–5 Minutes)

Follow this sequence during the live presentation:

## 1. App Functionality (~1 min)
- [ ] Open `http://3.24.178.221:30080` in the browser.
- [ ] Log in (or sign up), open a project, and create/update a requirement (FR/NFR, High/Medium/Low).
- [ ] Show the **Live SRS Preview** and export (PDF / `.docx` / `.md`).
- [ ] Note the current `App Version` in the page footer.

## 2. Code Change in GitHub `main` (~45 sec)
- [ ] Open `src/version.js` on GitHub (or locally and push/merge a PR to `main`).
- [ ] Update the version string (for example, `v1.0.3` → `v1.0.4 - Live Demo`) and commit/merge to `main`.

## 3. CI/CD Pipeline Run (~1 min)
- [ ] Open the **Actions** tab in GitHub and click the running `cicd` workflow.
- [ ] Point out the three stages:
  1. `test` (ESLint + `node:test`)
  2. `build-scan-push` (Docker build + Trivy `CRITICAL` scan + GHCR push)
  3. `deploy` (`kubectl apply` + zero-downtime `rollout status`)

## 4. Live Verification (~30 sec)
- [ ] Refresh `http://3.24.178.221:30080` and show the updated version in the footer.
- [ ] Run `curl -s http://3.24.178.221:30080/health` to confirm `{"status":"ok","version":"..."}`.

## 5. Grafana, Loki & Prometheus (~1 min)
- [ ] Open Grafana at `http://3.24.178.221:30030`.
- [ ] Show **Prometheus** metrics: request rate, latency, and `up` status for `namespace="reqflow"`.
- [ ] Show **Loki** live JSON container logs (`{namespace="reqflow"}`).
- [ ] Optionally hit `/simulate-error` to show `status=500` in logs/metrics and `ReqFlowHigh5xxRate` alert state.
