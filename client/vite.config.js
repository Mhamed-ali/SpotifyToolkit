import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { contentPolicy } from './contentPolicy.js'

const BACKEND_TARGET = 'https://localhost:8888';

const createProxyConfig = (rewriteFn) => ({
    target: BACKEND_TARGET,
    changeOrigin: true,
    secure: false,
    ...(rewriteFn ? { rewrite: rewriteFn } : {})
});

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react(), basicSsl(), contentPolicy()],
    // A browser loads only the fonts of the chosen theme, so none of them belong inside the style sheet
    build: { assetsInlineLimit: file => (/\.woff2?$/.test(file) ? false : undefined) },
    server: {
        host: true,
        https: true,
        proxy: {
            '/auth': createProxyConfig(),
            '/api/auth': createProxyConfig(),
            '/login': createProxyConfig(),
            '/callback': createProxyConfig(),
            '/health': createProxyConfig((path) => path.replace(/^\/health/, ''))
        }
    }
})
