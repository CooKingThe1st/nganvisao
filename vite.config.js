import { defineConfig } from 'vite';
import { resolve } from 'path';
import fs from 'fs';

const LOCAL_VAULT_FILE = resolve(__dirname, '.vgc-cloud-vault.local.json');
const LOCAL_ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'iloveuet';

function readLocalVault() {
  try {
    if (fs.existsSync(LOCAL_VAULT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_VAULT_FILE, 'utf8'));
      return {
        updatedAt: parsed.updatedAt || null,
        slots: Array.isArray(parsed.slots) ? parsed.slots : [],
      };
    }
  } catch {
    // ignore corrupt local cache
  }
  return { updatedAt: null, slots: [] };
}

function attachLocalCloudMiddleware(middlewares) {
  middlewares.use('/api/vgc/cloud', (req, res) => {
    const send = (status, body) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };

    const provided = String(req.headers['x-admin-passcode'] || '');
    if (!provided || provided !== LOCAL_ADMIN_PASSCODE) {
      return send(401, { ok: false, code: 'UNAUTHORIZED', error: 'Invalid admin passcode.' });
    }

    if (req.method === 'GET') {
      const vault = readLocalVault();
      return send(200, { ok: true, storage: 'local-dev', updatedAt: vault.updatedAt, slots: vault.slots });
    }

    if (req.method === 'POST') {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        try {
          const body = JSON.parse(raw || '{}');
          const vault = readLocalVault();
          const now = new Date().toISOString();

          if (body.action === 'delete') {
            vault.slots = vault.slots.filter((s) => s.id !== String(body.slotId || ''));
            vault.updatedAt = now;
            fs.writeFileSync(LOCAL_VAULT_FILE, JSON.stringify(vault, null, 2));
            return send(200, { ok: true, storage: 'local-dev', updatedAt: now, slots: vault.slots });
          }

          if (body.action === 'save') {
            const name = String(body.name || 'My VGC Team').trim().slice(0, 48) || 'My VGC Team';
            const slotId = body.slotId ? String(body.slotId) : `team_${Date.now().toString(36)}`;
            const record = {
              id: slotId,
              name,
              updatedAt: now,
              doubles: body.doubles !== false,
              shinyView: Boolean(body.shinyView),
              myTeam: Array.isArray(body.myTeam) ? body.myTeam.slice(0, 6) : [],
              oppTeam: Array.isArray(body.oppTeam) ? body.oppTeam.slice(0, 6) : [],
            };
            const existingIdx = vault.slots.findIndex((s) => s.id === slotId || s.name.toLowerCase() === name.toLowerCase());
            if (existingIdx !== -1) {
              record.id = vault.slots[existingIdx].id;
              vault.slots[existingIdx] = record;
            } else {
              vault.slots.unshift(record);
              vault.slots = vault.slots.slice(0, 12);
            }
            vault.updatedAt = now;
            fs.writeFileSync(LOCAL_VAULT_FILE, JSON.stringify(vault, null, 2));
            return send(200, { ok: true, storage: 'local-dev', savedSlot: record, updatedAt: now, slots: vault.slots });
          }

          return send(400, { ok: false, error: 'Unsupported action.' });
        } catch {
          return send(400, { ok: false, error: 'Invalid JSON body.' });
        }
      });
      return;
    }

    return send(405, { ok: false, error: 'Method not allowed.' });
  });
}

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        pokemon: resolve(__dirname, 'pokemon/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api/adoptastar': {
        target: 'https://nonprofit.adoptastar.org',
        changeOrigin: true,
        rewrite: (path) => {
          if (path.startsWith('/api/adoptastar/search')) {
            return path.replace(/^\/api\/adoptastar\/search/, '/');
          } else {
            return path.replace(/^\/api\/adoptastar/, '/stars');
          }
        },
        configure: (proxy) => {
          proxy.on('error', (err) => console.error('[Proxy Error]', err));
          proxy.on('proxyReq', (proxyReq, req) => {
            proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            console.log('[Proxy Request]', req.method, req.url, '->', proxyReq.path);
          });
          proxy.on('proxyRes', (proxyRes, req) => {
            console.log('[Proxy Response]', proxyRes.statusCode, req.url);
          });
        },
      },
    },
  },
  plugins: [
    {
      name: 'entry-nexus-dev-api',
      configureServer(server) {
        attachLocalCloudMiddleware(server.middlewares);
        server.middlewares.use((req, res, next) => {
          console.log('[REQ LOG]', req.method, req.url);
          next();
        });
      },
      configurePreviewServer(server) {
        attachLocalCloudMiddleware(server.middlewares);
      },
    },
  ],
});
