/**
 * Metro config with a dev-server proxy for the ILMU API.
 *
 * The ILMU gateway (api.ilmu.ai) does not send CORS headers, so browser
 * (react-native-web) fetches to it are blocked. On web the app therefore
 * calls same-origin `/v1/*` endpoints (see src/services/ilmuAi.ts) and this
 * proxy forwards them to the real host — only in the dev server.
 *
 * Native (Expo Go / APK) builds are unaffected: they hit the API directly
 * because native fetch has no CORS restriction.
 */

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Read the target from .env so the proxy follows EXPO_PUBLIC_ILMU_API_BASE_URL.
const fs = require('fs');
const path = require('path');
function readEnv(name) {
  try {
    const raw = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    const line = raw.split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line ? line.slice(name.length + 1).trim() : undefined;
  } catch {
    return undefined;
  }
}

const ILMU_ORIGIN = (readEnv('EXPO_PUBLIC_ILMU_API_BASE_URL') || 'https://api.ilmu.ai/v1')
  .replace(/\/v1\/?$/, '');

const previous = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    // Let Metro build its normal middleware chain first…
    const metroMiddleware = previous ? previous(middleware, server) : middleware;
    // …then wrap it so /v1/* is intercepted before Metro sees it.
    return (req, res, next) => {
      if (req.url && req.url.startsWith('/v1/')) {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', async () => {
          try {
            const body = chunks.length ? Buffer.concat(chunks) : undefined;
            const proxyRes = await fetch(ILMU_ORIGIN + req.url, {
              method: req.method,
              headers: {
                'Content-Type': 'application/json',
                ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
              },
              body: body && body.length > 0 ? body : undefined,
            });
            const payload = Buffer.from(await proxyRes.arrayBuffer());
            res.writeHead(proxyRes.status, {
              'Content-Type': proxyRes.headers.get('content-type') || 'application/json',
            });
            res.end(payload);
          } catch {
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'proxy failed' }));
          }
        });
        return;
      }
      metroMiddleware(req, res, next);
    };
  },
};

module.exports = config;
