import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, cpSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const chartingLibraryPath = resolve(__dirname, '../charting_library-master/charting_library');

function advancedChartsAssets(): Plugin {
  return {
    name: 'advanced-charts-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        let pathname: string;
        try {
          pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
        } catch (error) {
          next(error);
          return;
        }
        const prefix = '/charting_library/';
        if (!pathname.startsWith(prefix)) {
          next();
          return;
        }

        let relativePath: string;
        try {
          relativePath = decodeURIComponent(pathname.slice(prefix.length));
        } catch (error) {
          next(error);
          return;
        }
        const assetPath = resolve(chartingLibraryPath, relativePath);
        if (!assetPath.startsWith(`${chartingLibraryPath}${sep}`)) {
          next(new Error('Invalid Advanced Charts asset path.'));
          return;
        }
        const contentTypes: Record<string, string> = {
          '.css': 'text/css',
          '.cur': 'image/x-icon',
          '.js': 'application/javascript',
          '.png': 'image/png',
          '.svg': 'image/svg+xml',
          '.woff2': 'font/woff2',
        };
        response.setHeader('Content-Type', contentTypes[extname(assetPath)] ?? 'application/octet-stream');
        createReadStream(assetPath)
          .on('error', (error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') {
              response.statusCode = 404;
              response.end();
            } else next(error);
          })
          .pipe(response);
      });
    },
    writeBundle(outputOptions) {
      const outputDir = resolve(outputOptions.dir ?? 'dist');
      cpSync(chartingLibraryPath, resolve(outputDir, 'charting_library'), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), advancedChartsAssets()],
  server: {
    host: 'localhost',
    port: 3001,
    strictPort: true,
    watch: {
      usePolling: process.platform === 'win32',
      interval: 1000,
    },
  },
});
