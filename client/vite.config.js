import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  build: {
    // El arranque de un boton compila delante del profesor. React mas los
    // iconos pasan de los 500 kB por defecto, y el bloque amarillo de aviso
    // parecia un error en la ventana de la consola. 1 MB es el umbral real a
    // partir del cual habria que preocuparse por esta aplicacion.
    chunkSizeWarningLimit: 1000
  },
  server: {
    host: true, // Listen on all network addresses (LAN) so phones on same Wi-Fi can open it!
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      }
    }
  }
})
