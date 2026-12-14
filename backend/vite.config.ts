/** Bundles the API and everything it calculates with into one file for Node. */
import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'src/api/main.ts', outDir: 'dist', target: 'node20', emptyOutDir: true },
})
