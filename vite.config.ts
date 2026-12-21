import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const srcDir = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:\/)/,
  '$1'
);

/**
 * Inlines the small compiled stylesheet (~6.4 KB gzip) into index.html so
 * mobile FCP/LCP avoids a render-blocking external CSS round-trip.
 * Tightened CSP SHA-256 hashes are written to dist/_headers by
 * scripts/build-csp-headers.mjs immediately after Vite finishes bundling.
 */
function inlineSingleStylesheet(): Plugin {
  return {
    name: 'threadzz-inline-css',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      const bundle = ctx.bundle;
      if (!bundle) return html;
      let output = html;
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && fileName.endsWith('.css')) {
          const css = String(chunk.source).replace(/<\/style/gi, '<\\/style');
          const linkPattern = new RegExp(
            `<link\\s+rel="stylesheet"[^>]*href="/${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`,
            'i'
          );
          if (linkPattern.test(output)) {
            output = output.replace(linkPattern, `<style>${css}</style>`);
            delete bundle[fileName];
          }
        }
      }
      return output;
    },
  };
}

export default defineConfig({
  plugins: [react(), inlineSingleStylesheet()],
  resolve: {
    alias: {
      '@': srcDir,
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query'],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
