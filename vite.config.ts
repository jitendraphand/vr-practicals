import { defineConfig } from 'vite';

// Relative paths, so the same build works at a domain's root, in a GitHub Pages folder, or inside an app package.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
