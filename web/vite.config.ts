import { defineConfig } from 'vite'

// base relativa: o mesmo build funciona no GitHub Pages em qualquer nome de repositório
export default defineConfig({
  base: './',
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
})
