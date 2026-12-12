import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/** 仅开发服务器通过 SSH 读取汇总数据；凭证和 Umami 接口不暴露给浏览器。 */
export function developmentStats(env: Record<string, string>): Plugin {
  return {
    name: 'development-stats',
    apply: 'serve',
    configureServer(server) {
      let cached: string | undefined
      let refreshedAt = 0
      let pending: Promise<string> | undefined
      const readStats = async () => {
        const host = env.WWWSS_STATS_SSH_HOST
        const key = env.WWWSS_STATS_SSH_KEY
        const port = env.WWWSS_STATS_SSH_PORT || '22'
        const website = env.WWWSS_STATS_WEBSITE_ID
        const tokenFile = env.WWWSS_STATS_TOKEN_FILE
        if (!host || !/^[a-zA-Z0-9_.-]+@[a-zA-Z0-9.-]+$/.test(host) || !key ||
          !/^\d+$/.test(port) || !/^[a-fA-F0-9-]{36}$/.test(website || '') ||
          !/^\/[a-zA-Z0-9_./-]+$/.test(tokenFile || '')) throw new Error('Missing development statistics configuration')
        const source = await readFile(resolve(server.config.root, 'scripts/refresh-stats.py'), 'utf8')
        // 以模块身份执行后只调用采集函数，绝不调用写文件的 refresh/main。
        const command = `UMAMI_WEBSITE_ID='${website}' UMAMI_TOKEN_FILE='${tokenFile}' python3 -c 'import sys,json; ns={"__name__":"dev_stats"}; exec(sys.stdin.read(),ns); print(json.dumps(ns["collect_stats"]()))'`
        return new Promise<string>((resolveResult, reject) => {
          const child = execFile('ssh', ['-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8',
            '-o', 'StrictHostKeyChecking=yes', '-i', key, '-p', port, host, command],
          { timeout: 45000, maxBuffer: 256 * 1024 }, (error, stdout) => {
            if (error) { reject(new Error('Development statistics unavailable')); return }
            try {
              JSON.parse(stdout)
              resolveResult(stdout)
            } catch { reject(new Error('Invalid development statistics response')) }
          })
          child.stdin?.on('error', () => { /* SSH 失败统一由回调处理。 */ })
          child.stdin?.end(source)
        })
      }
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/stats.json') { next(); return }
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.setHeader('Cache-Control', 'no-store')
        if (cached && Date.now() - refreshedAt < 60000) { response.end(cached); return }
        if (!pending) {
          pending = readStats().then(data => {
            cached = data
            refreshedAt = Date.now()
            return data
          }).finally(() => { pending = undefined })
        }
        pending.then(data => response.end(data)).catch(() => {
          // 不回退到 public 中的示例数据；前端会保留最近成功值。
          response.statusCode = 503
          response.end(JSON.stringify({ error: 'Statistics temporarily unavailable' }))
        })
      })
    },
  }
}
