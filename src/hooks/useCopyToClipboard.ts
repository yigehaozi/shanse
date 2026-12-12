import { useState, useCallback } from 'react'

export function useCopyToClipboard() {
  const [copiedText, setCopiedText] = useState<string | null>(null)

  const copy = useCallback(async (text: string): Promise<boolean> => {
    if (!navigator.clipboard) {
      // Fallback for older browsers
      const previousFocus = document.activeElement
      const textArea = document.createElement('textarea')
      try {
        textArea.value = text
        textArea.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
        document.body.appendChild(textArea)
        textArea.select()
        const success = document.execCommand('copy')
        if (success) {
          setCopiedText(text)
          return true
        }
        return false
      } catch (error) {
        console.error('Copy failed:', error)
        return false
      } finally {
        textArea.remove()
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true })
        }
      }
    }

    try {
      await navigator.clipboard.writeText(text)
      setCopiedText(text)
      return true
    } catch (error) {
      console.error('Copy failed:', error)
      return false
    }
  }, [])

  const reset = useCallback(() => {
    setCopiedText(null)
  }, [])

  return { copy, copiedText, reset }
}
