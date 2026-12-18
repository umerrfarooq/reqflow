## Importing the Grafana Dashboard

1. Open Grafana (live cluster `http://3.24.178.221:30030` or local compose `http://localhost:3001`).
2. Go to **Dashboards → New → Import**.
3. Upload `monitoring/grafana-dashboard.json`.
4. Select your **Prometheus** and **Loki** datasources when prompted (the JSON uses datasource variables instead of hardcoded UIDs) and click **Import**.
