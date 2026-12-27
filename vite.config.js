import { defineConfig } from 'vite';
import { resolve } from 'path';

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
            // Rewrite /api/adoptastar/search?... to /?...
            return path.replace(/^\/api\/adoptastar\/search/, '/');
          } else {
            // Rewrite /api/adoptastar/ID to /stars/ID
            return path.replace(/^\/api\/adoptastar/, '/stars');
          }
        },
        configure: (proxy, options) => {
          proxy.on('error', (err, req, res) => {
            console.error('[Proxy Error]', err);
          });
          proxy.on('proxyReq', (proxyReq, req, res) => {
            proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            console.log('[Proxy Request]', req.method, req.url, '->', proxyReq.path);
          });
          proxy.on('proxyRes', (proxyRes, req, res) => {
            console.log('[Proxy Response]', proxyRes.statusCode, req.url);
          });
        }
      }
    }
  },
  plugins: [
    {
      name: 'logger-plugin',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          console.log("[REQ LOG]", req.method, req.url);
          next();
        });
      }
    }
  ]
});
