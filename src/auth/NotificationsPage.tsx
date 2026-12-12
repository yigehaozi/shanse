import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CommentIcon, SignalBellIcon } from '../blog/BlogIcons'
import {
  AiAssistantAvatar,
  ArcadeGridIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  GlobeGridIcon,
  InboxIcon,
  InfoSquareIcon,
  MarketStoreIcon,
  ShanshiCoinIcon,
  SlidersIcon,
  StatusDotIcon,
  TrashIcon,
  UserIcon,
} from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { SwissPagination } from '../components/SwissPagination'
import { useEconomyConfig } from '../economy/economyApi'
import { GuestbookAvatar } from '../guestbook/shared'
import { Link } from '../router'
import { getCirclesI18n } from '../utils/i18n-circles'
import { getEconomyCopy, getShanshiHubCopy } from '../utils/i18n-economy'
import { getLocaleTag, type Language } from '../utils/languages'
import {
  clearReadNotifications,
  deleteNotification,
  fetchNotifications,
  markNotificationsRead,
  type NotificationItem,
} from './authApi'
import { beginAjaxActivity, getAjaxCache, setAjaxCache, userCacheScope } from '../utils/ajaxCache'
import { useAuth } from './AuthContext'
import './auth.css'

type CategoryFilter = 'all' | 'replies' | 'mentions' | 'economy' | 'governance'

const REPLY_NOTIF_TYPES = new Set([
  'thread_reply',
  'reply_reply',
  'reply_quoted',
  'thread_accepted',
  'ai_reply',
  'thread_watch_reply',
  'post_comment_reply',
  'board_watch_thread',
  'content_reaction',
  'event_rsvp',
])

const ECONOMY_NOTIF_TYPES = new Set([
  'coin_tip',
  'coin_bounty',
  'coin_unlock',
  'coin_milestone',
  'coin_admin_adjust',
  'thread_boosted',
])

function resolveNotifBucket(type: string): Exclude<CategoryFilter, 'all'> {
  if (REPLY_NOTIF_TYPES.has(type)) return 'replies'
  if (type === 'mention') return 'mentions'
  if (ECONOMY_NOTIF_TYPES.has(type)) return 'economy'
  return 'governance'
}

const QUICK_HEADING_I18N: Record<Language, string> = {
  zh: '快捷入口',
  'zh-TW': '快捷入口',
  en: 'Shortcuts',
  ja: 'ショートカット',
  ko: '바로가기',
  ru: 'Быстрые ссылки',
  fr: 'Raccourcis',
  de: 'Schnellzugriff',
  es: 'Accesos rápidos',
  pt: 'Atalhos',
}

const NOTIF_EXTRA_I18N: Record<
  Language,
  {
    clearRead: string
    clearedToast: string
    deleteOne: string
    deletedToast: string
    justRead: string
    backHome: string
    catSystemGov: string
    metricUnread: string
    metricTotal: string
    groupViews: string
    groupCategories: string
    quickPrefsShort: string
    quickWalletShort: string
    quickMarketShort: string
    quickHomeShort: string
  }
> = {
  zh: {
    clearRead: '清空已读',
    clearedToast: '已清空已读通知',
    deleteOne: '删除通知',
    deletedToast: '已删除通知',
    justRead: '刚刚看过',
    backHome: '返回首页',
    catSystemGov: '系统与治理',
    metricUnread: '未读',
    metricTotal: '全部',
    groupViews: '视图筛选',
    groupCategories: '消息分类',
    quickPrefsShort: '通知偏好',
    quickWalletShort: '山石钱包',
    quickMarketShort: '山石市集',
    quickHomeShort: '返回首页',
  },
  'zh-TW': {
    clearRead: '清空已讀',
    clearedToast: '已清空已讀通知',
    deleteOne: '刪除通知',
    deletedToast: '已刪除通知',
    justRead: '剛剛看過',
    backHome: '返回首頁',
    catSystemGov: '系統與治理',
    metricUnread: '未讀',
    metricTotal: '全部',
    groupViews: '檢視篩選',
    groupCategories: '訊息分類',
    quickPrefsShort: '通知偏好',
    quickWalletShort: '山石錢包',
    quickMarketShort: '山石市集',
    quickHomeShort: '返回首頁',
  },
  en: {
    clearRead: 'Clear read',
    clearedToast: 'Read notifications cleared',
    deleteOne: 'Remove notification',
    deletedToast: 'Notification removed',
    justRead: 'Viewed',
    backHome: 'Back to Home',
    catSystemGov: 'System & Governance',
    metricUnread: 'Unread',
    metricTotal: 'Total',
    groupViews: 'Views',
    groupCategories: 'Categories',
    quickPrefsShort: 'Preferences',
    quickWalletShort: 'Wallet',
    quickMarketShort: 'Market',
    quickHomeShort: 'Home',
  },
  ja: {
    clearRead: '既読を削除',
    clearedToast: '既読の通知を削除しました',
    deleteOne: '通知を削除',
    deletedToast: '通知を削除しました',
    justRead: '確認済み',
    backHome: 'ホームへ戻る',
    catSystemGov: 'システム・運営',
    metricUnread: '未読',
    metricTotal: '合計',
    groupViews: '表示',
    groupCategories: 'カテゴリ',
    quickPrefsShort: '通知設定',
    quickWalletShort: 'ウォレット',
    quickMarketShort: '山石市集',
    quickHomeShort: 'ホーム',
  },
  ko: {
    clearRead: '읽은 알림 비우기',
    clearedToast: '읽은 알림을 비웠습니다',
    deleteOne: '알림 삭제',
    deletedToast: '알림이 삭제되었습니다',
    justRead: '확인됨',
    backHome: '홈으로 돌아가기',
    catSystemGov: '시스템 · 운영',
    metricUnread: '읽지 않음',
    metricTotal: '전체',
    groupViews: '보기',
    groupCategories: '카테고리',
    quickPrefsShort: '알림 설정',
    quickWalletShort: '산석 지갑',
    quickMarketShort: '산석 마켓',
    quickHomeShort: '홈',
  },
  ru: {
    clearRead: 'Очистить прочитанные',
    clearedToast: 'Прочитанные уведомления удалены',
    deleteOne: 'Удалить уведомление',
    deletedToast: 'Уведомление удалено',
    justRead: 'Просмотрено',
    backHome: 'На главную',
    catSystemGov: 'Система и модерация',
    metricUnread: 'Непрочит.',
    metricTotal: 'Всего',
    groupViews: 'Фильтр',
    groupCategories: 'Категории',
    quickPrefsShort: 'Настройки',
    quickWalletShort: 'Кошелёк',
    quickMarketShort: 'Маркет',
    quickHomeShort: 'Главная',
  },
  fr: {
    clearRead: 'Effacer les lues',
    clearedToast: 'Notifications lues effacées',
    deleteOne: 'Supprimer la notification',
    deletedToast: 'Notification supprimée',
    justRead: 'Vu',
    backHome: 'Retour à l’accueil',
    catSystemGov: 'Système & Modération',
    metricUnread: 'Non lues',
    metricTotal: 'Total',
    groupViews: 'Vues',
    groupCategories: 'Catégories',
    quickPrefsShort: 'Préférences',
    quickWalletShort: 'Portefeuille',
    quickMarketShort: 'Marché',
    quickHomeShort: 'Accueil',
  },
  de: {
    clearRead: 'Gelesene leeren',
    clearedToast: 'Gelesene Benachrichtigungen entfernt',
    deleteOne: 'Benachrichtigung entfernen',
    deletedToast: 'Benachrichtigung entfernt',
    justRead: 'Gesehen',
    backHome: 'Zur Startseite',
    catSystemGov: 'System & Moderation',
    metricUnread: 'Ungelesen',
    metricTotal: 'Gesamt',
    groupViews: 'Ansicht',
    groupCategories: 'Kategorien',
    quickPrefsShort: 'Optionen',
    quickWalletShort: 'SS-Wallet',
    quickMarketShort: 'SS-Markt',
    quickHomeShort: 'Start',
  },
  es: {
    clearRead: 'Limpiar leídas',
    clearedToast: 'Notificaciones leídas eliminadas',
    deleteOne: 'Eliminar notificación',
    deletedToast: 'Notificación eliminada',
    justRead: 'Visto',
    backHome: 'Volver al inicio',
    catSystemGov: 'Sistema y moderación',
    metricUnread: 'Sin leer',
    metricTotal: 'Total',
    groupViews: 'Vistas',
    groupCategories: 'Categorías',
    quickPrefsShort: 'Ajustes',
    quickWalletShort: 'Cartera',
    quickMarketShort: 'Mercado',
    quickHomeShort: 'Inicio',
  },
  pt: {
    clearRead: 'Limpar lidas',
    clearedToast: 'Notificações lidas removidas',
    deleteOne: 'Remover notificação',
    deletedToast: 'Notificação removida',
    justRead: 'Visto',
    backHome: 'Voltar ao início',
    catSystemGov: 'Sistema e moderação',
    metricUnread: 'Não lidas',
    metricTotal: 'Total',
    groupViews: 'Vistas',
    groupCategories: 'Categorias',
    quickPrefsShort: 'Ajustes',
    quickWalletShort: 'Carteira',
    quickMarketShort: 'Mercado',
    quickHomeShort: 'Início',
  },
}

export function NotificationsPage({ language }: { language: Language }) {
  const dict = getCirclesI18n(language)
  const t = dict.notifications
  const ecoCopy = getEconomyCopy(language)
  const hubCopy = getShanshiHubCopy(language)
  const ecoCfg = useEconomyConfig()
  const extra = NOTIF_EXTRA_I18N[language] || NOTIF_EXTRA_I18N.en
  const {
    user,
    authReady,
    unreadCount,
    notificationTotal,
    openAuthModal,
    applyNotificationSummary,
  } = useAuth()

  const [unreadOnly, setUnreadOnly] = useState(false)
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all')
  const notifCacheKey = `auth:notifications:${userCacheScope(user?.id)}:${unreadOnly ? 'unread' : 'all'}`
  const [items, setItems] = useState<NotificationItem[]>(
    () => getAjaxCache<NotificationItem[]>(notifCacheKey, { allowStale: true }) ?? [],
  )
  const [hydrated, setHydrated] = useState(() => Boolean(getAjaxCache(notifCacheKey, { allowStale: true })))
  const hydratedRef = useRef(hydrated)
  hydratedRef.current = hydrated
  const [loading, setLoading] = useState(() => !getAjaxCache(notifCacheKey, { allowStale: true }))
  const [busy, setBusy] = useState(false)
  // Keep track of items that were unread when viewed during this visit so they retain subtle visual feedback
  const [justReadIds, setJustReadIds] = useState<string[]>([])
  const autoMarkedIdsRef = useRef<Set<string>>(new Set())

  const load = useCallback(async () => {
    if (!authReady) return
    if (!user) {
      setItems([])
      setHydrated(true)
      setLoading(false)
      return
    }
    const cached = getAjaxCache<NotificationItem[]>(notifCacheKey, { allowStale: true })
    if (cached) {
      setItems(cached)
      setHydrated(true)
      setLoading(false)
    } else if (!hydratedRef.current) {
      setLoading(true)
    }
    const doneAjax = beginAjaxActivity()
    try {
      const res = await fetchNotifications({ unread: unreadOnly, limit: 60 })
      const loaded = res.items || []
      setAjaxCache(notifCacheKey, loaded, 30_000)
      setItems(loaded)
      setHydrated(true)
      applyNotificationSummary({
        unreadCount: Number(res.unreadCount || 0),
        totalCount:
          typeof res.totalAll === 'number'
            ? res.totalAll
            : !unreadOnly
              ? Number(res.total ?? loaded.length)
              : undefined,
        unreadByCircle: res.unreadByCircle,
        broadcast: false,
      })
    } finally {
      doneAjax()
      setLoading(false)
    }
  }, [authReady, user, unreadOnly, notifCacheKey, applyNotificationSummary])

  useEffect(() => {
    void load()
  }, [load])

  // Auto-mark visible unread notifications as read once viewed on /notifications so badges always clear after reading
  useEffect(() => {
    if (!user || loading) return
    const pendingIds = items
      .filter((i) => !i.isRead && !autoMarkedIdsRef.current.has(i.id))
      .map((i) => i.id)
    if (pendingIds.length === 0) return

    let cancelled = false
    let timer: number | null = null

    const runAutoMark = () => {
      if (cancelled || document.visibilityState !== 'visible') return
      pendingIds.forEach((id) => autoMarkedIdsRef.current.add(id))
      void markNotificationsRead({ ids: pendingIds })
        .then((res) => {
          if (cancelled) return
          applyNotificationSummary({
            unreadCount: res.unreadCount,
            totalCount: res.totalCount,
            unreadByCircle: res.unreadByCircle,
            broadcast: true,
          })
          setJustReadIds((prev) => {
            const merged = new Set(prev)
            pendingIds.forEach((id) => merged.add(id))
            return [...merged]
          })
          setItems((prev) =>
            prev.map((item) => (pendingIds.includes(item.id) ? { ...item, isRead: true } : item)),
          )
        })
        .catch(() => {
          pendingIds.forEach((id) => autoMarkedIdsRef.current.delete(id))
        })
    }

    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        timer = window.setTimeout(runAutoMark, 450)
      }
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [user, loading, items, applyNotificationSummary])

  const justReadSet = useMemo(() => new Set(justReadIds), [justReadIds])

  const catCounts = useMemo(() => {
    const unread = { replies: 0, mentions: 0, economy: 0, governance: 0 }
    const total = { replies: 0, mentions: 0, economy: 0, governance: 0 }
    for (const i of items) {
      const bucket = resolveNotifBucket(i.type)
      total[bucket]++
      if (!i.isRead) unread[bucket]++
    }
    return { unread, total }
  }, [items])

  const filteredItems = useMemo(() => {
    if (catFilter === 'all') return items
    return items.filter((i) => resolveNotifBucket(i.type) === catFilter)
  }, [items, catFilter])

  const NOTIF_PAGE_SIZE = 20
  const [page, setPage] = useState(1)
  const listTopRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    setPage(1)
  }, [catFilter, unreadOnly])

  const safePage = Math.max(1, Math.min(page, Math.max(1, Math.ceil(filteredItems.length / NOTIF_PAGE_SIZE))))
  const pagedItems = useMemo(
    () => filteredItems.slice((safePage - 1) * NOTIF_PAGE_SIZE, safePage * NOTIF_PAGE_SIZE),
    [filteredItems, safePage],
  )

  const handleMarkItemRead = async (item: NotificationItem, silent = false) => {
    if (item.isRead) return
    const siblingIds = item.threadId
      ? items.filter((x) => !x.isRead && x.threadId === item.threadId).map((x) => x.id)
      : [item.id]
    const targetIds = siblingIds.length > 0 ? siblingIds : [item.id]
    targetIds.forEach((id) => autoMarkedIdsRef.current.add(id))

    // Optimistic local & badge update so navigating away immediately clears the badge
    setItems((prev) =>
      unreadOnly
        ? prev.filter((i) => !targetIds.includes(i.id))
        : prev.map((i) => (targetIds.includes(i.id) ? { ...i, isRead: true } : i)),
    )
    applyNotificationSummary({
      unreadCount: Math.max(0, unreadCount - targetIds.length),
      broadcast: false,
    })

    setBusy(true)
    try {
      const res = item.threadId
        ? await markNotificationsRead({ threadId: item.threadId })
        : await markNotificationsRead({ ids: targetIds })
      applyNotificationSummary({
        unreadCount: res.unreadCount,
        totalCount: res.totalCount,
        unreadByCircle: res.unreadByCircle,
        broadcast: true,
      })
      if (!silent) toast.success(t.markRead, 1800)
    } catch {
      targetIds.forEach((id) => autoMarkedIdsRef.current.delete(id))
    } finally {
      setBusy(false)
    }
  }

  const handleMarkAll = async () => {
    setBusy(true)
    try {
      const res = await markNotificationsRead({ all: true })
      applyNotificationSummary({
        unreadCount: res.unreadCount,
        totalCount: res.totalCount,
        unreadByCircle: res.unreadByCircle,
        broadcast: true,
      })
      setItems((prev) => (unreadOnly ? [] : prev.map((i) => ({ ...i, isRead: true }))))
      toast.success(t.markAllRead, 2000)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteOne = async (id: string) => {
    setBusy(true)
    try {
      const res = await deleteNotification(id)
      setItems((prev) => prev.filter((i) => i.id !== id))
      setJustReadIds((prev) => prev.filter((x) => x !== id))
      applyNotificationSummary({
        unreadCount: res.unreadCount,
        totalCount: res.totalCount,
        unreadByCircle: res.unreadByCircle,
        broadcast: true,
      })
      toast.success(extra.deletedToast, 1600)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  const handleClearRead = async () => {
    setBusy(true)
    try {
      const res = await clearReadNotifications()
      setItems((prev) => prev.filter((i) => !i.isRead))
      setJustReadIds([])
      applyNotificationSummary({
        unreadCount: res.unreadCount,
        totalCount: res.totalCount,
        unreadByCircle: res.unreadByCircle,
        broadcast: true,
      })
      toast.success(extra.clearedToast, 1800)
    } catch {
      toast.error(dict.auth.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  if (!authReady) {
    return (
      <div className="acc-page">
        <div className="notif-shell">
          <aside className="notif-rail" aria-hidden="true">
            <div className="notif-rail-inner">
              <div className="notif-rail-head">{t.title}</div>
            </div>
          </aside>
          <main className="notif-main">
            <div className="notif-main-inner">
              <div className="acc-panel">...</div>
            </div>
          </main>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="auth-gate-page">
        <section className="auth-standalone notif-unauth-card">
          <div className="auth-standalone-head">
            <h1>{t.title}</h1>
            <p className="notif-unauth-sub">{t.subtitle}</p>
          </div>
          <div className="auth-standalone-body">
            <div className="auth-alert">{dict.auth.loginTitle}</div>
            <div className="auth-actions" style={{ justifyContent: 'flex-start' }}>
              <button
                type="button"
                className="auth-btn is-primary"
                onClick={() => openAuthModal('login')}
              >
                {dict.nav.login}
              </button>
              <Link to="/" className="auth-btn">
                {extra.backHome}
              </Link>
            </div>
          </div>
        </section>
      </div>
    )
  }

  const locale = getLocaleTag(language)
  const totalShown = Math.max(notificationTotal, unreadOnly ? 0 : items.length)
  const hasReadItems = items.some((i) => i.isRead) || Math.max(0, totalShown - unreadCount) > 0

  return (
    <div className="acc-page">
      <div className="notif-shell">
        {/* Left Sticky Site-Wide Signal Rail (>= 900px) / Horizontal Tab Bar (<= 899px) */}
        <aside className="notif-rail" aria-label={t.title}>
          <div className="notif-rail-inner">
            <div className="notif-rail-summary">
              <div className="notif-rail-head">
                <span className="notif-rail-head-ico" aria-hidden="true">
                  <SignalBellIcon size={14} />
                </span>
                <span className="notif-rail-head-title">{t.title}</span>
              </div>

              <div className="notif-rail-metrics">
                <button
                  type="button"
                  className={`notif-rail-metric${unreadOnly ? ' is-selected' : ''}`}
                  aria-pressed={unreadOnly}
                  onClick={() => {
                    setUnreadOnly(true)
                    setCatFilter('all')
                  }}
                >
                  <span>{extra.metricUnread}</span>
                  <strong className={unreadCount > 0 ? 'is-accent' : undefined}>
                    {unreadCount}
                  </strong>
                </button>
                <button
                  type="button"
                  className={`notif-rail-metric${!unreadOnly && catFilter === 'all' ? ' is-selected' : ''}`}
                  aria-pressed={!unreadOnly && catFilter === 'all'}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('all')
                  }}
                >
                  <span>{extra.metricTotal}</span>
                  <strong>{totalShown}</strong>
                </button>
              </div>
            </div>

            <nav className="acc-side-nav notif-side-nav" role="tablist" aria-label={t.title}>
              <div className="acc-nav-group">
                <div className="acc-nav-group-label">{extra.groupViews}</div>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!unreadOnly && catFilter === 'all'}
                  className={`acc-nav-btn${!unreadOnly && catFilter === 'all' ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('all')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <InboxIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{t.allTab}</span>
                  </span>
                  {totalShown > 0 && <span className="acc-nav-count">{totalShown}</span>}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={unreadOnly}
                  className={`acc-nav-btn${unreadOnly ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(true)
                    setCatFilter('all')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <SignalBellIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{t.unreadOnly}</span>
                  </span>
                  {unreadCount > 0 && (
                    <span className="acc-tag is-alert">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>
              </div>

              <div className="acc-nav-group">
                <div className="acc-nav-group-label">{extra.groupCategories}</div>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!unreadOnly && catFilter === 'replies'}
                  className={`acc-nav-btn${!unreadOnly && catFilter === 'replies' ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('replies')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <CommentIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{t.prefReplies}</span>
                  </span>
                  {catCounts.unread.replies > 0 ? (
                    <span className="acc-tag is-alert">{catCounts.unread.replies}</span>
                  ) : !unreadOnly && catCounts.total.replies > 0 ? (
                    <span className="acc-nav-count">{catCounts.total.replies}</span>
                  ) : null}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!unreadOnly && catFilter === 'mentions'}
                  className={`acc-nav-btn${!unreadOnly && catFilter === 'mentions' ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('mentions')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <UserIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{t.prefMentions}</span>
                  </span>
                  {catCounts.unread.mentions > 0 ? (
                    <span className="acc-tag is-alert">{catCounts.unread.mentions}</span>
                  ) : !unreadOnly && catCounts.total.mentions > 0 ? (
                    <span className="acc-nav-count">{catCounts.total.mentions}</span>
                  ) : null}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!unreadOnly && catFilter === 'economy'}
                  className={`acc-nav-btn${!unreadOnly && catFilter === 'economy' ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('economy')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <ShanshiCoinIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{ecoCopy.notifTabEconomy}</span>
                  </span>
                  {catCounts.unread.economy > 0 ? (
                    <span className="acc-tag is-alert">{catCounts.unread.economy}</span>
                  ) : !unreadOnly && catCounts.total.economy > 0 ? (
                    <span className="acc-nav-count">{catCounts.total.economy}</span>
                  ) : null}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!unreadOnly && catFilter === 'governance'}
                  className={`acc-nav-btn${!unreadOnly && catFilter === 'governance' ? ' is-active' : ''}`}
                  onClick={() => {
                    setUnreadOnly(false)
                    setCatFilter('governance')
                  }}
                >
                  <span className="notif-nav-main">
                    <span className="notif-nav-ico" aria-hidden="true">
                      <InfoSquareIcon size={14} />
                    </span>
                    <span className="acc-nav-label">{extra.catSystemGov}</span>
                  </span>
                  {catCounts.unread.governance > 0 ? (
                    <span className="acc-tag is-alert">{catCounts.unread.governance}</span>
                  ) : !unreadOnly && catCounts.total.governance > 0 ? (
                    <span className="acc-nav-count">{catCounts.total.governance}</span>
                  ) : null}
                </button>
              </div>
            </nav>

            <div className="acc-side-quick">
              <div className="acc-quick-heading">{QUICK_HEADING_I18N[language]}</div>
              <div className="acc-quick-grid">
                <Link to="/me?tab=prefs" className="acc-quick-tile" title={t.prefsTitle}>
                  <SlidersIcon size={13} />
                  <span>{extra.quickPrefsShort}</span>
                </Link>
                {ecoCfg?.enabled !== false && (
                  <>
                    <Link to="/me?tab=wallet" className="acc-quick-tile" title={ecoCopy.walletTab}>
                      <ShanshiCoinIcon size={13} />
                      <span>{extra.quickWalletShort}</span>
                    </Link>
                    <Link to="/shanshi" className="acc-quick-tile" title={hubCopy.hubNavLabel}>
                      <MarketStoreIcon size={13} />
                      <span>{extra.quickMarketShort}</span>
                    </Link>
                    {ecoCfg?.games?.enabled !== false && (
                      <Link to="/arcade" className="acc-quick-tile" title={hubCopy.tabArcade}>
                        <ArcadeGridIcon size={13} />
                        <span>{hubCopy.tabArcade}</span>
                      </Link>
                    )}
                  </>
                )}
                <Link to="/me" className="acc-quick-tile" title={dict.nav.account}>
                  <UserIcon size={13} />
                  <span>{dict.nav.account}</span>
                </Link>
                <Link to="/" className="acc-quick-tile" title={extra.backHome}>
                  <GlobeGridIcon size={13} />
                  <span>{extra.quickHomeShort}</span>
                </Link>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Dedicated Signal Inbox Stream */}
        <main className="notif-main">
          <div className="notif-main-inner">
            <header ref={listTopRef} className="notif-head">
              <div className="notif-head-copy">
                <h1>{t.title}</h1>
                <p className="notif-head-sub">{t.subtitle}</p>
              </div>
              <div className="notif-head-actions">
                <Link to="/me?tab=prefs" className="auth-btn notif-action-btn">
                  <SlidersIcon size={13} />
                  <span>{t.prefsTitle}</span>
                </Link>
                {hasReadItems && (
                  <button
                    type="button"
                    className="auth-btn notif-action-btn"
                    disabled={busy}
                    onClick={() => void handleClearRead()}
                  >
                    <TrashIcon size={13} />
                    <span>{extra.clearRead}</span>
                  </button>
                )}
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="auth-btn is-primary notif-action-btn"
                    disabled={busy}
                    onClick={() => void handleMarkAll()}
                  >
                    <CheckIcon size={13} />
                    <span>{t.markAllRead}</span>
                  </button>
                )}
              </div>
            </header>

            {loading && !hydrated ? (
              <div className="acc-panel">...</div>
            ) : filteredItems.length === 0 ? (
              <div className="notif-empty">
                <div className="notif-empty-ico" aria-hidden="true">
                  <InboxIcon size={20} strokeWidth={1.6} />
                </div>
                <div className="notif-empty-title">{t.empty}</div>
                <div className="auth-hint">{t.subtitle}</div>
                <div className="notif-empty-actions">
                  <Link to="/" className="auth-btn is-primary notif-action-btn">
                    <span>{extra.backHome}</span>
                    <ArrowRightIcon size={12} />
                  </Link>
                  <Link to="/me?tab=prefs" className="auth-btn notif-action-btn">
                    <SlidersIcon size={13} />
                    <span>{t.prefsTitle}</span>
                  </Link>
                </div>
              </div>
            ) : (
              <>
              <div className="notif-list">
                {pagedItems.map((item) => {
                  const isJustRead = item.isRead && justReadSet.has(item.id)
                  return (
                    <div
                      key={item.id}
                      className={`notif-item${!item.isRead ? ' is-unread' : isJustRead ? ' is-just-read' : ''}`}
                    >
                      <div className="notif-avatar-slot">
                        {item.type === 'ai_reply' || item.actor?.username === 'ai' ? (
                          <Link
                            to="/u/ai"
                            className="notif-ai-avatar-link"
                            aria-label="@ai"
                          >
                            <AiAssistantAvatar size={36} />
                          </Link>
                        ) : (
                          <GuestbookAvatar
                            seed={item.actor?.username || item.id}
                            avatarUrl={item.actor?.avatarUrl}
                            frame={item.actor?.avatarFrame}
                            size={36}
                          />
                        )}
                      </div>
                      <div className="notif-body">
                        <Link
                          to={item.linkUrl || '/'}
                          className="notif-title"
                          onClick={() => {
                            if (!item.isRead) void handleMarkItemRead(item, true)
                          }}
                        >
                          {!item.isRead && (
                            <StatusDotIcon size={7} className="notif-unread-dot" />
                          )}
                          <span>{item.title}</span>
                        </Link>
                        {item.excerpt && <p className="notif-excerpt">{item.excerpt}</p>}
                      </div>
                      <div className="notif-meta">
                        <span className="acc-tag">
                          {(t.types as Record<string, string>)[item.type] ||
                            (item.type === 'coin_tip'
                              ? ecoCopy.kindLabels.tip_received
                              : item.type === 'coin_bounty'
                                ? ecoCopy.kindLabels.bounty_won
                                : item.type === 'coin_unlock'
                                  ? ecoCopy.kindLabels.resource_unlock_earn
                                  : item.type === 'coin_milestone'
                                    ? ecoCopy.notifTabEconomy
                                    : item.type === 'coin_admin_adjust'
                                      ? ecoCopy.kindLabels.admin_adjust
                                      : item.type)}
                        </span>
                        {isJustRead && (
                          <span className="acc-tag is-accent">{extra.justRead}</span>
                        )}
                        {item.circle && (
                          <Link
                            to={`/f/${encodeURIComponent(item.circle.slug)}`}
                            className="notif-circle-link"
                            onClick={() => {
                              if (!item.isRead) void handleMarkItemRead(item, true)
                            }}
                          >
                            /f/{item.circle.slug} · {item.circle.name}
                          </Link>
                        )}
                        <span className="notif-time">
                          {new Date(item.createdAt).toLocaleString(locale, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="notif-item-actions">
                        {!item.isRead && (
                          <button
                            type="button"
                            className="auth-btn is-quiet notif-read-btn"
                            disabled={busy}
                            onClick={() => void handleMarkItemRead(item)}
                          >
                            {t.markRead}
                          </button>
                        )}
                        <button
                          type="button"
                          className="notif-del-btn"
                          disabled={busy}
                          aria-label={extra.deleteOne}
                          title={extra.deleteOne}
                          onClick={() => void handleDeleteOne(item.id)}
                        >
                          <CloseIcon size={12} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <SwissPagination
                page={safePage}
                pageSize={NOTIF_PAGE_SIZE}
                totalItems={filteredItems.length}
                onPageChange={setPage}
                language={language}
                scrollTargetRef={listTopRef}
              />
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
