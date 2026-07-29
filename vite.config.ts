/// <reference types="vitest/config" />
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function rescoIndex(): Plugin {
  return {
    name: 'resco-deploy-index',
    closeBundle() {
      writeFileSync(
        resolve(__dirname, 'dist/www/index.html'),
        `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <title>Essential Sales CRM</title>
  <link rel="stylesheet" href="./assets/app.css">
</head>
<body>
  <div id="root"></div>
  <script src="./JSBridge.js"></script>
  <script src="./assets/app.js"></script>
</body>
</html>`,
      )
    },
  }
}

export default defineConfig(({ command }) => ({
  base: './',
  publicDir: false,
  plugins: [react(), rescoIndex()],
  // Vite library mode does not replace process.env.NODE_ENV, but React,
  // react-dom, and the scheduler read it at module init. On a Resco device
  // WebView there is no `process` global, so the unreplaced reference throws
  // and the app renders a blank screen. Statically define it for the build.
  // Scoped to `build` only so Vitest keeps React's development build (which
  // exports `act`); the production bundle shape is unchanged.
  ...(command === 'build' ? { define: { 'process.env.NODE_ENV': JSON.stringify('production') } } : {}),
  build: {
    target: 'es2020',
    outDir: 'dist/www',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: resolve(__dirname, 'src/main.tsx'),
      name: 'EssentialCRM',
      formats: ['iife'],
      fileName: () => 'assets/app.js',
    },
    rollupOptions: {
      output: {
        assetFileNames: (asset) =>
          asset.name?.endsWith('.css') ? 'assets/app.css' : 'assets/[name][extname]',
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: { provider: 'v8', reporter: ['text', 'html'] },
  },
}))
