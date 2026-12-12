const PREF_KEY = 'wwwss-upload-webp-v1'

export function loadWebpOptimizePref(): boolean {
  try {
    const saved = localStorage.getItem(PREF_KEY)
    return saved === null ? true : saved === '1'
  } catch {
    return true
  }
}

export function saveWebpOptimizePref(enabled: boolean) {
  try {
    localStorage.setItem(PREF_KEY, enabled ? '1' : '0')
  } catch {
    /* ignore */
  }
}

/**
 * High-quality client-side PNG/JPEG -> WebP optimizer (max edge 2400px, quality 0.88).
 * Preserves GIF (animated), WebP, AVIF, and small files (< 48 KB), and falls back to the
 * original file whenever WebP output is not smaller.
 */
export async function maybeOptimizeImageToWebp(
  file: File,
  enabled = true,
  maxDimension = 2400,
  quality = 0.88,
): Promise<{ file: File; savedBytes: number }> {
  if (!enabled || typeof document === 'undefined') {
    return { file, savedBytes: 0 }
  }
  const type = (file.type || '').toLowerCase()
  if (type !== 'image/png' && type !== 'image/jpeg' && type !== 'image/jpg') {
    return { file, savedBytes: 0 }
  }
  if (file.size < 48 * 1024) {
    return { file, savedBytes: 0 }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement | null>(resolve => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => resolve(null)
      el.src = objectUrl
    })
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return { file, savedBytes: 0 }
    }

    let targetW = img.naturalWidth
    let targetH = img.naturalHeight
    const longest = Math.max(targetW, targetH)
    if (longest > maxDimension) {
      const ratio = maxDimension / longest
      targetW = Math.max(1, Math.round(targetW * ratio))
      targetH = Math.max(1, Math.round(targetH * ratio))
    }

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return { file, savedBytes: 0 }
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>(resolve => {
      canvas.toBlob(b => resolve(b), 'image/webp', quality)
    })
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size * 0.96) {
      return { file, savedBytes: 0 }
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image'
    const webpFile = new File([blob], `${baseName}.webp`, {
      type: 'image/webp',
      lastModified: Date.now(),
    })
    return { file: webpFile, savedBytes: Math.max(0, file.size - webpFile.size) }
  } catch {
    return { file, savedBytes: 0 }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
