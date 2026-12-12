import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AdminApp } from '../admin/AdminApp'
import { tryAutoReloadStaleChunk } from '../components/ChunkErrorBoundary'
import '../tokens.css'
import '../components/role-badge.css'
import '../styles/layout.css'

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', event => {
    if (tryAutoReloadStaleChunk()) {
      event.preventDefault()
    }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
)
