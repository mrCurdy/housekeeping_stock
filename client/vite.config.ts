import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const API_TARGET = process.env.VITE_API_TARGET ?? 'http://localhost:3000';

const path = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path('./src') },
  },
  build: {
    // ExcelJS (~1 MB) is its own chunk, loaded only when "Excel" is clicked (lib/excel.ts).
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
    // In dev the API lives on the Express server; the proxy keeps everything same-origin.
    proxy: { '/api': { target: API_TARGET, changeOrigin: true } },
    // What `/@fs/` may read. Only the sources: the repo root also holds the database, its
    // snapshots and the deploy backups (`vite --host` shows them to the whole LAN).
    fs: {
      allow: [path('.'), path('../shared'), path('../node_modules')],
      // `deny` replaces Vite's default list, so its entries are repeated here.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '*.{db,db-wal,db-shm,db-journal,sqlite,sqlite3}',
      ],
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
  },
});
