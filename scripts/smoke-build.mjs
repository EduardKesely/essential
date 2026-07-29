import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const output = resolve(root, 'dist', 'www')
const required = ['index.html', 'assets/app.js', 'assets/app.css']
const fail = (message) => {
  throw new Error(`Build smoke failed: ${message}`)
}

for (const file of required) {
  if (!existsSync(resolve(output, file))) fail(`missing ${file}`)
}

const html = readFileSync(resolve(output, 'index.html'), 'utf8')
const bundle = readFileSync(resolve(output, 'assets', 'app.js'), 'utf8')
const resources = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)].map((match) => match[1])

for (const resource of resources) {
  if (!resource.startsWith('./')) fail(`resource path is not relative: ${resource}`)
  if (/^(?:https?:)?\/\//i.test(resource)) fail(`remote runtime resource found: ${resource}`)
}

const bridgeIndex = html.indexOf('src="./JSBridge.js"')
const appIndex = html.indexOf('src="./assets/app.js"')
if (bridgeIndex < 0) fail('index.html does not load the host-supplied JSBridge.js')
if (appIndex < 0) fail('index.html does not load assets/app.js')
if (bridgeIndex > appIndex) fail('JSBridge.js must load before app.js')

const appTag = html.match(/<script\b[^>]*src=["']\.\/assets\/app\.js["'][^>]*>/i)?.[0]
if (!appTag) fail('app.js script tag is missing')
if (/\btype=["']module["']/i.test(appTag)) fail('app.js must be loaded as a classic script')
if (!/^\s*(?:\(function\s*\(|\(\(\)\s*=>)/.test(bundle)) fail('app.js is not a self-contained IIFE')
if (/\bimport\.meta\b|__vitePreload/.test(bundle)) fail('app.js contains module-only or lazy chunk runtime code')
if (/^\s*(?:import|export)\s/m.test(bundle)) fail('app.js contains ESM syntax')

// A Resco device WebView has no Node globals. An unreplaced process.env.*
// reference (common in Vite library mode) throws at init and blanks the app.
if (/process\.env\b/.test(bundle)) fail('app.js references process.env (define it at build time)')

const unexpectedChunks = readdirSync(resolve(output, 'assets'))
  .filter((file) => file.endsWith('.js') && file !== 'app.js')
if (unexpectedChunks.length) fail(`unexpected lazy chunks: ${unexpectedChunks.join(', ')}`)

console.log(`Build smoke passed: ${required.length} build files, ${resources.length} relative resources, classic IIFE bundle.`)
