import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { developmentStats } from './scripts/dev-stats'

/** 让 /admin 与 /admin/index.html 在开发及本地预览下均自动重定向至 /admin/，与生产 Nginx 规则一致 */
function adminDirectoryRedirect(): Plugin {
  const middleware = (
    req: { url?: string },
    res: { statusCode: number; setHeader: (k: string, v: string) => void; end: () => void },
    next: () => void,
  ) => {
    const raw = req.url ?? ''
    const qIndex = raw.indexOf('?')
    const pathname = qIndex === -1 ? raw : raw.slice(0, qIndex)
    const search = qIndex === -1 ? '' : raw.slice(qIndex)
    if (pathname === '/admin' || pathname === '/admin/index.html') {
      res.statusCode = 301
      res.setHeader('Location', `/admin/${search}`)
      res.end()
      return
    }
    next()
  }

  return {
    name: 'admin-directory-redirect',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

const apiTarget = process.env.WWWSS_API_TARGET || 'http://127.0.0.1:8788'

const apiProxy = {
  '/api': apiTarget,
  '/uploads': apiTarget,
  '/rss.xml': apiTarget,
  '/forum/rss.xml': apiTarget,
  '^/(?:f|c)/[^/]+/rss\\.xml$': apiTarget,
  '^/t/[^/]+\\.md$': apiTarget,
  '/feed.json': apiTarget,
  '/links.opml': apiTarget,
  '/llms.txt': apiTarget,
  '/sitemap.xml': apiTarget,
  '^/posts/.+\\.md$': apiTarget,
}

export default defineConfig(({ mode, isSsrBuild }) => ({
  // 开发统计配置只供 Node 服务端使用，不采用会暴露给浏览器的 VITE_ 前缀。
  plugins: [react(), adminDirectoryRedirect(), developmentStats(loadEnv(mode, process.cwd(), 'WWWSS_STATS_'))],
  server: {
    proxy: apiProxy,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.guestbook-admin.txt', '**/data/**'] },
  },
  preview: {
    proxy: apiProxy,
  },
  build: {
    minify: 'esbuild',
    cssMinify: true,
    rollupOptions: isSsrBuild
      ? undefined
      : {
          input: { main: 'index.html', admin: 'admin/index.html' },
          output: {
            manualChunks(id) {
              if (
                id.includes('node_modules/react-dom') ||
                id.includes('node_modules/react/') ||
                id.includes('node_modules/scheduler')
              ) {
                return 'vendor-react'
              }
              if (id.includes('node_modules/markdown-it') || id.includes('node_modules/highlight.js')) {
                return 'vendor-markdown'
              }
              if (id.includes('node_modules/boring-avatars')) {
                return 'vendor-avatars'
              }
              if (
                id.includes('node_modules/world-atlas') ||
                id.includes('node_modules/d3-geo') ||
                id.includes('node_modules/topojson-client')
              ) {
                return 'vendor-globe-geo'
              }
              if (id.includes('node_modules/@tiptap') || id.includes('node_modules/prosemirror')) {
                return 'vendor-tiptap'
              }
              if (id.includes('node_modules/cobe')) {
                return 'vendor-cobe'
              }
            },
          },
        },
  },
}))
