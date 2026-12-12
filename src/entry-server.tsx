import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import type { Language } from './utils/constants'
import App from './App'

/** 构建期零依赖 SSR 入口：按指定语种输出博客优先首屏外壳 HTML 供 dist/index.html 与服务端多语种静态壳预渲染 */
export function render(lang: Language = 'en'): string {
  return renderToString(
    <StrictMode>
      <App ssrHydrate ssrLang={lang} />
    </StrictMode>,
  )
}
