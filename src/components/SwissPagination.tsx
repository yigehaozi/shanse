import type { RefObject } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from './SwissIcons'
import type { Language } from '../utils/languages'
import './SwissPagination.css'

interface PagerCopy {
  navAria: string
  prev: string
  next: string
  range: (start: number, end: number, total: number) => string
  pageAria: (page: number) => string
}

const PAGER_I18N: Record<Language, PagerCopy> = {
  zh: {
    navAria: '分页导航',
    prev: '上一页',
    next: '下一页',
    range: (s, e, t) => `第 ${s}–${e} 项 / 共 ${t} 项`,
    pageAria: (p) => `第 ${p} 页`,
  },
  'zh-TW': {
    navAria: '分頁導覽',
    prev: '上一頁',
    next: '下一頁',
    range: (s, e, t) => `第 ${s}–${e} 項 / 共 ${t} 項`,
    pageAria: (p) => `第 ${p} 頁`,
  },
  en: {
    navAria: 'Pagination',
    prev: 'Prev',
    next: 'Next',
    range: (s, e, t) => `${s}–${e} of ${t}`,
    pageAria: (p) => `Page ${p}`,
  },
  ja: {
    navAria: 'ページネーション',
    prev: '前へ',
    next: '次へ',
    range: (s, e, t) => `${s}–${e} 件 / 全 ${t} 件`,
    pageAria: (p) => `${p} ページ`,
  },
  ko: {
    navAria: '페이지 탐색',
    prev: '이전',
    next: '다음',
    range: (s, e, t) => `${s}–${e} / 총 ${t}개`,
    pageAria: (p) => `${p}페이지`,
  },
  ru: {
    navAria: 'Навигация по страницам',
    prev: 'Назад',
    next: 'Далее',
    range: (s, e, t) => `${s}–${e} из ${t}`,
    pageAria: (p) => `Страница ${p}`,
  },
  fr: {
    navAria: 'Pagination',
    prev: 'Préc.',
    next: 'Suiv.',
    range: (s, e, t) => `${s}–${e} sur ${t}`,
    pageAria: (p) => `Page ${p}`,
  },
  de: {
    navAria: 'Seitennavigation',
    prev: 'Zurück',
    next: 'Weiter',
    range: (s, e, t) => `${s}–${e} von ${t}`,
    pageAria: (p) => `Seite ${p}`,
  },
  es: {
    navAria: 'Paginación',
    prev: 'Ant.',
    next: 'Sig.',
    range: (s, e, t) => `${s}–${e} de ${t}`,
    pageAria: (p) => `Página ${p}`,
  },
  pt: {
    navAria: 'Paginação',
    prev: 'Ant.',
    next: 'Próx.',
    range: (s, e, t) => `${s}–${e} de ${t}`,
    pageAria: (p) => `Página ${p}`,
  },
}

function buildPageWindow(current: number, totalPages: number): Array<number | 'gap-l' | 'gap-r'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  const pages: Array<number | 'gap-l' | 'gap-r'> = [1]
  const start = Math.max(2, Math.min(current - 1, totalPages - 4))
  const end = Math.min(totalPages - 1, Math.max(current + 1, 4))
  if (start > 2) pages.push('gap-l')
  for (let p = start; p <= end; p += 1) pages.push(p)
  if (end < totalPages - 1) pages.push('gap-r')
  pages.push(totalPages)
  return pages
}

export interface SwissPaginationProps {
  page: number
  pageSize: number
  totalItems: number
  onPageChange: (nextPage: number) => void
  language?: Language
  scrollTargetRef?: RefObject<HTMLElement | null>
  className?: string
}

export function SwissPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  language = 'zh',
  scrollTargetRef,
  className = '',
}: SwissPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)))
  if (totalPages <= 1) return null

  const safePage = Math.max(1, Math.min(page, totalPages))
  const startIdx = (safePage - 1) * pageSize + 1
  const endIdx = Math.min(totalItems, safePage * pageSize)
  const copy = PAGER_I18N[language] || PAGER_I18N.en
  const items = buildPageWindow(safePage, totalPages)

  function go(next: number) {
    const clamped = Math.max(1, Math.min(next, totalPages))
    if (clamped === safePage) return
    onPageChange(clamped)
    if (scrollTargetRef?.current) {
      const rect = scrollTargetRef.current.getBoundingClientRect()
      const top = Math.max(0, window.scrollY + rect.top - 84)
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }

  return (
    <nav className={`sw-pager${className ? ` ${className}` : ''}`} aria-label={copy.navAria}>
      <span className="sw-pager-info">{copy.range(startIdx, endIdx, totalItems)}</span>
      <div className="sw-pager-controls">
        <button
          type="button"
          className="sw-pager-btn"
          disabled={safePage <= 1}
          aria-label={copy.prev}
          onClick={() => go(safePage - 1)}
        >
          <ChevronLeftIcon size={11} />
          <span className="sw-pager-btn-label">{copy.prev}</span>
        </button>

        {items.map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              className={`sw-pager-num${item === safePage ? ' is-active' : ''}`}
              aria-label={copy.pageAria(item)}
              aria-current={item === safePage ? 'page' : undefined}
              onClick={() => go(item)}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="sw-pager-gap" aria-hidden="true">
              <EllipsisIcon size={12} />
            </span>
          ),
        )}

        <button
          type="button"
          className="sw-pager-btn"
          disabled={safePage >= totalPages}
          aria-label={copy.next}
          onClick={() => go(safePage + 1)}
        >
          <span className="sw-pager-btn-label">{copy.next}</span>
          <ChevronRightIcon size={11} />
        </button>
      </div>
    </nav>
  )
}
