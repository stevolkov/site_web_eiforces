import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// CSP injectée dans le build de production (en plus des en-têtes serveur).
// `frame-ancestors` et `upgrade-insecure-requests` ne sont pas inclus dans la
// balise <meta> (ignorés/à risque en prévisualisation HTTP) mais figurent dans
// les en-têtes des configurations de déploiement.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'inject-production-csp',
      apply: 'build',
      transformIndexHtml(html) {
        return html.replace(
          '</head>',
          `    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />\n  </head>`,
        )
      },
    },
  ],
  build: {
    // Explicite : aucune source map de production (pas de code source exposé).
    sourcemap: false,
    // Force un dossier dist propre : aucun ancien bundle référençant les
    // anciennes images locales ne doit subsister.
    emptyOutDir: true,
  },
})
