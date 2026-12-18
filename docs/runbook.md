## Manual One-Time Cluster Manifests (HPA & PDB)

The CI/CD `deploy` job only applies `namespace.yaml`, `configmap.yaml`, `reqflow-secret`, `deployment.yaml`, and `service.yaml`.
Apply `k8s/hpa.yaml` and `k8s/pdb.yaml` once manually from a machine with cluster access:

```bash
kubectl apply -f k8s/hpa.yaml -f k8s/pdb.yaml
```
