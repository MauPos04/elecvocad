import { defineConfig, type Plugin } from 'vitest/config';

/**
 * Production CSP: the dev server keeps the permissive policy from index.html (HMR websocket, Vite client),
 * but the built index.html drops 'unsafe-inline'/'unsafe-eval' from script-src and the ws: origins.
 * 'wasm-unsafe-eval' stays: the CSG engine (manifold) is WebAssembly.
 */
function productionCsp(): Plugin {
  return {
    name: 'elecvocad-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html
        .replace("script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'", "script-src 'self' 'wasm-unsafe-eval'")
        .replace("connect-src 'self' ws: wss:", "connect-src 'self'");
    },
  };
}

/**
 * Base path: relative ('./') by default so the build works from any folder. For GitHub Pages the
 * workflow sets BASE_PATH=/elecvocad/ (or /<repo>/).
 */
const base = process.env.BASE_PATH || './';

export default defineConfig({
  base,
  plugins: [productionCsp()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: { chunkSizeWarningLimit: 1500 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/unit/setup.ts'],
    server: { deps: { inline: ['three-bvh-csg', 'three-mesh-bvh'] } },
  },
});
