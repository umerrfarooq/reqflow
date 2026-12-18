const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const client = require('prom-client');
const APP_VERSION = require('./version');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    const val = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    process.env[key] = val;
  }
}
loadEnvFile(path.join(__dirname, '..', '.env'));

const app = express();
client.collectDefaultMetrics();
const labels = ['method', 'route', 'status'];
const total = new client.Counter({ name: 'http_requests_total', help: 'Total HTTP requests', labelNames: labels });
const latency = new client.Histogram({
  name: 'http_request_duration_seconds', help: 'HTTP latency', labelNames: labels,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
});

const appInfo = new client.Gauge({ name: 'app_info', help: 'Application version info', labelNames: ['version'] });
appInfo.set({ version: APP_VERSION }, 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const route = req.route ? req.route.path : 'static';
    const l = { method: req.method, route, status: res.statusCode };
    const secs = Number(process.hrtime.bigint() - start) / 1e9;
    total.inc(l); latency.observe(l, secs);
    console.log(JSON.stringify({ level: res.statusCode >= 500 ? 'error' : 'info', method: req.method, path: req.path, status: res.statusCode, ms: +(secs * 1000).toFixed(1) }));
  });
  next();
});

app.get('/health', (_req, res) => res.json({ status: 'ok', version: APP_VERSION }));
app.get('/api/version', (_req, res) => res.json({ version: APP_VERSION }));
app.get('/api/info', (_req, res) => res.json({
  version: APP_VERSION,
  hostname: os.hostname(),
  uptimeSeconds: Math.floor(process.uptime()),
  nodeVersion: process.version,
}));
app.get('/simulate-error', (_req, res) => res.status(500).json({ error: 'simulated 5xx for alert testing' }));
app.get('/metrics', async (_req, res) => { res.set('Content-Type', client.register.contentType); res.end(await client.register.metrics()); });
// Runtime config for the browser (comes from ConfigMap/Secret, never hardcoded)
app.get('/config.js', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.type('js').send('window.APP_CONFIG=' + JSON.stringify({
    SUPABASE_URL: process.env.SUPABASE_URL || '', SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  }) + ';');
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(express.static(path.join(__dirname, 'public')));

module.exports = app;
if (require.main === module) {
  const port = process.env.PORT || 3000;
  const server = app.listen(port, () => console.log(JSON.stringify({ level: 'info', msg: 'ReqFlow started', port, version: APP_VERSION })));
  function shutdown(signal) {
    console.log(JSON.stringify({ level: 'info', msg: 'Shutting down', signal }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}