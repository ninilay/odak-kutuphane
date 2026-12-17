import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Göreli yollar: GitHub Pages'te /odak-kutuphane/ gibi bir alt klasörde de çalışır
  base: './',
  server: { port: 5180 },
  // three.js tek başına ~900 kB; sahne zaten ayrı (lazy) yükleniyor
  build: { chunkSizeWarningLimit: 1200 },
})
