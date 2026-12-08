import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build`  -> dist/ (normal multi-file build)
// `npm run single` -> dist-single/index.html (one self-contained file, works offline from file://)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react()],
  build: mode === 'single'
    ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 100_000 }
    : { outDir: 'dist', chunkSizeWarningLimit: 4000 },
  server: { port: 5190 },
}));
