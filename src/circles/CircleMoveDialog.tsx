import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { SwissCheckIcon } from '../blog/BlogIcons'
import { SwissDialog } from '../components/SwissDialogs'
import { ArrowRightIcon } from '../components/SwissIcons'
import { toast } from '../components/SwissToast'
import { ApiError } from '../guestbook/shared'
import { getCirclesI18n } from '../utils/i18n-circles'
import type { Language } from '../utils/languages'
import { fetchCirclesDirectory, type CircleSummary } from './circlesApi'

const MOVE_COPY: Record<
  Language,
  {
    eyebrow: string
    threadLabel: string
    fromLabel: string
    toLabel: string
    pickPlaceholder: string
    searchPlaceholder: string
    reasonLabel: string
    reasonPlaceholder: string
    loading: string
    empty: string
    confirm: string
    moving: string
  }
> = {
  zh: {
    eyebrow: '跨板块迁移',
    threadLabel: '主题',
    fromLabel: '当前板块',
    toLabel: '目标板块',
    pickPlaceholder: '从下方选择一个目标板块',
    searchPlaceholder: '搜索目标板块名称或 slug…',
    reasonLabel: '移动说明（选填）',
    reasonPlaceholder: '填写跨板块移动原因，将记录在治理日志中…',
    loading: '正在加载可用板块列表…',
    empty: '没有找到其他可移入的活跃板块',
    confirm: '确认移动',
    moving: '移动中…',
  },
  'zh-TW': {
    eyebrow: '跨板塊遷移',
    threadLabel: '主題',
    fromLabel: '目前板塊',
    toLabel: '目標板塊',
    pickPlaceholder: '從下方選擇一個目標板塊',
    searchPlaceholder: '搜尋目標板塊名稱或 slug…',
    reasonLabel: '移動說明（選填）',
    reasonPlaceholder: '填寫跨板塊移動原因，將記錄於治理日誌…',
    loading: '正在載入可用板塊清單…',
    empty: '沒有找到其他可移入的活躍板塊',
    confirm: '確認移動',
    moving: '移動中…',
  },
  en: {
    eyebrow: 'BOARD TRANSFER',
    threadLabel: 'TOPIC',
    fromLabel: 'Current Board',
    toLabel: 'Target Board',
    pickPlaceholder: 'Select a target board below',
    searchPlaceholder: 'Filter boards by name or slug…',
    reasonLabel: 'Reason (optional)',
    reasonPlaceholder: 'Optional note recorded in moderation logs…',
    loading: 'Loading active boards…',
    empty: 'No other active boards available',
    confirm: 'Move Topic',
    moving: 'Moving…',
  },
  ja: {
    eyebrow: 'ボード間移動',
    threadLabel: 'トピック',
    fromLabel: '現在のボード',
    toLabel: '移動先ボード',
    pickPlaceholder: '下から移動先ボードを選択してください',
    searchPlaceholder: 'ボード名または slug で検索…',
    reasonLabel: '移動理由（任意）',
    reasonPlaceholder: '管理ログに記録するメモ（任意）…',
    loading: 'ボード一覧を読み込み中…',
    empty: '移動可能な他のアクティブなボードがありません',
    confirm: '移動を確定',
    moving: '移動中…',
  },
  ko: {
    eyebrow: '게시판 간 이동',
    threadLabel: '주제',
    fromLabel: '현재 게시판',
    toLabel: '대상 게시판',
    pickPlaceholder: '아래에서 이동할 게시판을 선택하세요',
    searchPlaceholder: '게시판 이름 또는 slug 검색…',
    reasonLabel: '이동 사유 (선택)',
    reasonPlaceholder: '관리 로그에 남길 사유를 입력하세요…',
    loading: '활성 게시판 목록을 불러오는 중…',
    empty: '이동 가능한 다른 활성 게시판이 없습니다',
    confirm: '이동 확인',
    moving: '이동 중…',
  },
  ru: {
    eyebrow: 'ПЕРЕНОС МЕЖДУ РАЗДЕЛАМИ',
    threadLabel: 'ТЕМА',
    fromLabel: 'Текущий раздел',
    toLabel: 'Целевой раздел',
    pickPlaceholder: 'Выберите целевой раздел ниже',
    searchPlaceholder: 'Поиск раздела по названию или slug…',
    reasonLabel: 'Причина (необязательно)',
    reasonPlaceholder: 'Примечание для журнала модерации…',
    loading: 'Загрузка активных разделов…',
    empty: 'Нет других доступных активных разделов',
    confirm: 'Перенести',
    moving: 'Перенос…',
  },
  de: {
    eyebrow: 'BOARD-VERSCHIEBUNG',
    threadLabel: 'THEMA',
    fromLabel: 'Aktuelles Board',
    toLabel: 'Ziel-Board',
    pickPlaceholder: 'Ziel-Board unten auswählen',
    searchPlaceholder: 'Boards nach Name oder Slug filtern…',
    reasonLabel: 'Grund (optional)',
    reasonPlaceholder: 'Optionaler Hinweis für das Moderationsprotokoll…',
    loading: 'Aktive Boards werden geladen…',
    empty: 'Keine weiteren aktiven Boards verfügbar',
    confirm: 'Verschieben',
    moving: 'Wird verschoben…',
  },
  fr: {
    eyebrow: 'TRANSFERT DE SALON',
    threadLabel: 'SUJET',
    fromLabel: 'Salon actuel',
    toLabel: 'Salon cible',
    pickPlaceholder: 'Sélectionnez un salon cible ci-dessous',
    searchPlaceholder: 'Filtrer par nom ou slug…',
    reasonLabel: 'Motif (facultatif)',
    reasonPlaceholder: 'Note facultative pour le journal de modération…',
    loading: 'Chargement des salons actifs…',
    empty: 'Aucun autre salon actif disponible',
    confirm: 'Déplacer',
    moving: 'Déplacement…',
  },
  es: {
    eyebrow: 'TRASLADO DE FORO',
    threadLabel: 'TEMA',
    fromLabel: 'Foro actual',
    toLabel: 'Foro destino',
    pickPlaceholder: 'Selecciona un foro destino abajo',
    searchPlaceholder: 'Filtrar foros por nombre o slug…',
    reasonLabel: 'Motivo (opcional)',
    reasonPlaceholder: 'Nota opcional para el registro de moderación…',
    loading: 'Cargando foros activos…',
    empty: 'No hay otros foros activos disponibles',
    confirm: 'Mover tema',
    moving: 'Moviendo…',
  },
  pt: {
    eyebrow: 'TRANSFERÊNCIA DE FÓRUM',
    threadLabel: 'TÓPICO',
    fromLabel: 'Fórum atual',
    toLabel: 'Fórum de destino',
    pickPlaceholder: 'Selecione um fórum de destino abaixo',
    searchPlaceholder: 'Filtrar fóruns por nome ou slug…',
    reasonLabel: 'Motivo (opcional)',
    reasonPlaceholder: 'Nota opcional registrada no log de moderação…',
    loading: 'Carregando fóruns ativos…',
    empty: 'Nenhum outro fórum ativo disponível',
    confirm: 'Mover tópico',
    moving: 'Movendo…',
  },
}

export function CircleMoveDialog({
  open,
  language,
  currentCircle,
  threadTitle,
  onConfirm,
  onClose,
}: {
  open: boolean
  language: Language
  currentCircle: CircleSummary
  threadTitle: string
  onConfirm: (target: CircleSummary, reason: string) => Promise<void>
  onClose: () => void
}) {
  const dict = getCirclesI18n(language)
  const copy = MOVE_COPY[language] || MOVE_COPY.en
  const [circles, setCircles] = useState<CircleSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelectedId('')
    setReason('')
    const ac = new AbortController()
    setLoading(true)
    fetchCirclesDirectory({ limit: 60, sort: 'active' }, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return
        setCircles((res.circles || []).filter((c) => c.id !== currentCircle.id && c.status === 'active'))
      })
      .catch((err) => {
        if (ac.signal.aborted || (err as ApiError).name === 'AbortError') return
        toast.error((err as ApiError).message || dict.auth.errors.generic)
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false)
      })
    return () => ac.abort()
  }, [open, currentCircle.id, dict.auth.errors.generic])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return circles
    return circles.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.tagline.toLowerCase().includes(q),
    )
  }, [circles, query])

  const selectedCircle = useMemo(
    () => circles.find((c) => c.id === selectedId) || null,
    [circles, selectedId],
  )

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedCircle || busy) return
    setBusy(true)
    try {
      await onConfirm(selectedCircle, reason.trim())
    } catch (err) {
      toast.error((err as ApiError).message || dict.auth.errors.generic)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SwissDialog
      open={open}
      title={dict.thread.moveAction}
      onClose={busy ? () => {} : onClose}
      className="cr-move-dialog"
    >
      <form className="auth-dialog-body cr-move-form" onSubmit={handleSubmit}>
        <div className="cr-move-route">
          <div className="cr-move-endpoint">
            <span className="cr-move-kicker">{copy.fromLabel}</span>
            <strong className="cr-move-ep-name">{currentCircle.name}</strong>
            <span className="cr-move-ep-slug">/f/{currentCircle.slug}</span>
          </div>
          <span className="cr-move-arrow" aria-hidden="true">
            <ArrowRightIcon size={14} />
          </span>
          <div className={`cr-move-endpoint${selectedCircle ? ' is-selected' : ''}`}>
            <span className="cr-move-kicker">{copy.toLabel}</span>
            <strong className="cr-move-ep-name">
              {selectedCircle ? selectedCircle.name : copy.pickPlaceholder}
            </strong>
            <span className="cr-move-ep-slug">
              {selectedCircle ? `/f/${selectedCircle.slug}` : '—'}
            </span>
          </div>
        </div>

        <div className="cr-move-thread-ref" title={threadTitle}>
          <span>{copy.threadLabel}</span>
          <strong>{threadTitle}</strong>
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="cr-move-search">
            {dict.thread.moveTargetLabel}
          </label>
          <input
            id="cr-move-search"
            type="search"
            className="auth-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            autoFocus
          />
        </div>

        <div className="cr-move-list" role="listbox" aria-label={dict.thread.moveTargetLabel}>
          {loading ? (
            <div className="cr-move-empty">{copy.loading}</div>
          ) : filtered.length === 0 ? (
            <div className="cr-move-empty">{copy.empty}</div>
          ) : (
            filtered.map((c) => {
              const active = c.id === selectedId
              return (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`cr-move-option${active ? ' is-selected' : ''}`}
                  onClick={() => setSelectedId(c.id)}
                >
                  <span className="cr-move-opt-emblem" aria-hidden="true">
                    {c.avatarUrl ? (
                      <img src={c.avatarUrl} alt="" />
                    ) : (
                      c.name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="cr-move-opt-body">
                    <span className="cr-move-opt-top">
                      <strong className="cr-move-opt-name">{c.name}</strong>
                      <span className="cr-move-opt-slug">/f/{c.slug}</span>
                    </span>
                    <span className="cr-move-opt-meta">
                      <span>{dict.circle.visibility[c.visibility]}</span>
                      <span>·</span>
                      <span>{dict.directory.memberCount(c.memberCount)}</span>
                      <span>·</span>
                      <span>{dict.directory.threadCount(c.threadCount)}</span>
                    </span>
                  </span>
                  <span className="cr-move-opt-check" aria-hidden="true">
                    {active && <SwissCheckIcon size={13} />}
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="cr-move-reason">
            {copy.reasonLabel}
          </label>
          <input
            id="cr-move-reason"
            type="text"
            className="auth-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={copy.reasonPlaceholder}
            maxLength={240}
          />
        </div>

        <div className="auth-actions sw-modal-actions">
          <button type="button" className="auth-btn" disabled={busy} onClick={onClose}>
            {dict.composer.cancel}
          </button>
          <button
            type="submit"
            className="auth-btn is-primary"
            disabled={!selectedCircle || busy}
          >
            {busy ? copy.moving : copy.confirm}
          </button>
        </div>
      </form>
    </SwissDialog>
  )
}
