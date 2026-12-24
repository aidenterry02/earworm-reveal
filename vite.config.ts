import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative asset paths let the same build run at any GitHub Pages subpath.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
