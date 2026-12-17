import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Çift tıklayınca açılan tek HTML dosyası üretir (sunucu gerekmez).
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'tek-dosya', chunkSizeWarningLimit: 2000 },
})
