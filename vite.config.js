import { defineConfig } from 'vite'

export default defineConfig({
  // Relative base so the build works under the GitHub Pages subpath.
  base: './',
  server: {
    port: 5173,
    open: false,
  },
})
