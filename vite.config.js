import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        customer: resolve(import.meta.dirname, 'customer/index.html'),
        admin: resolve(import.meta.dirname, 'customer/admin/index.html'),
        hospital: resolve(import.meta.dirname, 'customer/admin/hospital/index.html'),
        hosptial: resolve(import.meta.dirname, 'customer/admin/hosptial/index.html'),
      },
    },
  },
})
