import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { uapiSaying } from './server/uapi-saying.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), uapiSaying()],
})
