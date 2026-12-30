import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
