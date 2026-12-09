import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Ports come from the environment so a test run can sit beside a dev run (AMB-37).
const apiPort = Number(process.env.API_PORT ?? 8000)
const webPort = Number(process.env.WEB_PORT ?? 5173)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
    // The app cannot be shown in a frame on another site, and files are not sniffed as scripts.
    // Not a full content policy: the dev server's own scripts are inline (AMB-90).
    headers: {
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Process theme.css so the contrast test can read the tokens from it.
    css: { include: [/theme\.css/] },
  },
})
