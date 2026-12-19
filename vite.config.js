import { defineConfig } from 'vite';
// Relative base so the same build works at any address (GitHub Pages serves it under /<repo>/).
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
