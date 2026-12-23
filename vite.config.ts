import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  // The Worker runs next to it, see `dev` in package.json.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: { target: ['safari16.4', 'chrome111'] },
})
