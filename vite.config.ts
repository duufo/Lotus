import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

import react from '@vitejs/plugin-react';

export default defineConfig({
  define: { 'import.meta.env.LOTUS_DESKTOP': 'true' },
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/target/**', '**/release*/**', '**/mobile/toolchain/**', '**/mobile/android/**', '**/mobile/dist/**','**/*.log'] },
  },
  build: {
    rollupOptions: { input: ['index.html', 'release.html'] },
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
});
