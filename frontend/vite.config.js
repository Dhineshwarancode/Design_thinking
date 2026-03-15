import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        tailwindcss(),
    ],
    server: {
        host: true,
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:5000',
                changeOrigin: true,
                secure: false,
            },
            '/socket.io': {
                target: 'http://localhost:5000',
                changeOrigin: true,
                ws: true,
            },
            '/process': {
                target: 'http://localhost:5001',
                changeOrigin: true,
                secure: false,
            },
            '/session': {
                target: 'http://localhost:5001',
                changeOrigin: true,
                secure: false,
            }
        },
    },
})
