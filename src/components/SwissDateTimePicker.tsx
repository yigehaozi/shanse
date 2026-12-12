import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Language } from '../utils/languages'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './SwissIcons'
import './SwissDateTimePicker.css'

export interface SwissDateTimePickerProps {
  /** Local datetime string in `YYYY-MM-DDTHH:mm` format or empty string */
  value: string
  onChange: (next: string) => void
  language?: Language
  placeholder?: string
  ariaLabel?: string
  disabled?: boolean
}

interface DateTimePickerStrings {
  placeholder: string
  weekdays: readonly string[]
  clearAria: string
  prevMonth: string
  nextMonth: string
  timeLabel: string
  hourDec: string
  hourLabel: string
  hourInc: string
  minDec: string
  minLabel: string
  minInc: string
  now: string
  plus1h: string
  tomorrow9: string
  clear: string
  done: string
}

const DT_I18N: Record<Language, DateTimePickerStrings> = {
  zh: {
    placeholder: '选择日期与时间',
    weekdays: ['一', '二', '三', '四', '五', '六', '日'],
    clearAria: '清空时间',
    prevMonth: '上个月',
    nextMonth: '下个月',
    timeLabel: '时间',
    hourDec: '小时减一',
    hourLabel: '小时',
    hourInc: '小时加一',
    minDec: '分钟减五',
    minLabel: '分钟',
    minInc: '分钟加五',
    now: '此刻',
    plus1h: '+1小时',
    tomorrow9: '明早 09:00',
    clear: '清空',
    done: '确定',
  },
  'zh-TW': {
    placeholder: '選擇日期與時間',
    weekdays: ['一', '二', '三', '四', '五', '六', '日'],
    clearAria: '清空時間',
    prevMonth: '上個月',
    nextMonth: '下個月',
    timeLabel: '時間',
    hourDec: '小時減一',
    hourLabel: '小時',
    hourInc: '小時加一',
    minDec: '分鐘減五',
    minLabel: '分鐘',
    minInc: '分鐘加五',
    now: '此刻',
    plus1h: '+1小時',
    tomorrow9: '明早 09:00',
    clear: '清空',
    done: '確定',
  },
  en: {
    placeholder: 'Select date & time',
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    clearAria: 'Clear date & time',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    timeLabel: 'Time',
    hourDec: 'Decrease hour',
    hourLabel: 'Hour',
    hourInc: 'Increase hour',
    minDec: 'Decrease minute by 5',
    minLabel: 'Minute',
    minInc: 'Increase minute by 5',
    now: 'Now',
    plus1h: '+1h',
    tomorrow9: 'Tmrw 09:00',
    clear: 'Clear',
    done: 'Done',
  },
  ja: {
    placeholder: '日時を選択',
    weekdays: ['月', '火', '水', '木', '金', '土', '日'],
    clearAria: '日時をクリア',
    prevMonth: '前月',
    nextMonth: '翌月',
    timeLabel: '時刻',
    hourDec: '1時間戻す',
    hourLabel: '時',
    hourInc: '1時間進める',
    minDec: '5分戻す',
    minLabel: '分',
    minInc: '5分進める',
    now: '現在',
    plus1h: '+1時間',
    tomorrow9: '明朝 09:00',
    clear: 'クリア',
    done: '決定',
  },
  ko: {
    placeholder: '날짜 및 시간 선택',
    weekdays: ['월', '화', '수', '목', '금', '토', '일'],
    clearAria: '시간 지우기',
    prevMonth: '이전 달',
    nextMonth: '다음 달',
    timeLabel: '시간',
    hourDec: '시간 감소',
    hourLabel: '시',
    hourInc: '시간 증가',
    minDec: '5분 감소',
    minLabel: '분',
    minInc: '5분 증가',
    now: '지금',
    plus1h: '+1시간',
    tomorrow9: '내일 09:00',
    clear: '지우기',
    done: '확인',
  },
  ru: {
    placeholder: 'Выберите дату и время',
    weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    clearAria: 'Очистить время',
    prevMonth: 'Предыдущий месяц',
    nextMonth: 'Следующий месяц',
    timeLabel: 'Время',
    hourDec: 'Уменьшить час',
    hourLabel: 'Часы',
    hourInc: 'Увеличить час',
    minDec: 'Уменьшить минуты',
    minLabel: 'Минуты',
    minInc: 'Увеличить минуты',
    now: 'Сейчас',
    plus1h: '+1ч',
    tomorrow9: 'Завтра 09:00',
    clear: 'Очистить',
    done: 'Готово',
  },
  fr: {
    placeholder: 'Choisir date et heure',
    weekdays: ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'],
    clearAria: 'Effacer la date',
    prevMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    timeLabel: 'Heure',
    hourDec: 'Diminuer l’heure',
    hourLabel: 'Heure',
    hourInc: 'Augmenter l’heure',
    minDec: 'Diminuer les minutes',
    minLabel: 'Minutes',
    minInc: 'Augmenter les minutes',
    now: 'Maint.',
    plus1h: '+1h',
    tomorrow9: 'Demain 09:00',
    clear: 'Effacer',
    done: 'Valider',
  },
  de: {
    placeholder: 'Datum & Uhrzeit wählen',
    weekdays: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    clearAria: 'Zeit löschen',
    prevMonth: 'Vorheriger Monat',
    nextMonth: 'Nächster Monat',
    timeLabel: 'Zeit',
    hourDec: 'Stunde verringern',
    hourLabel: 'Stunde',
    hourInc: 'Stunde erhöhen',
    minDec: 'Minute verringern',
    minLabel: 'Minute',
    minInc: 'Minute erhöhen',
    now: 'Jetzt',
    plus1h: '+1 Std.',
    tomorrow9: 'Morgen 09:00',
    clear: 'Leeren',
    done: 'Fertig',
  },
  es: {
    placeholder: 'Seleccionar fecha y hora',
    weekdays: ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'],
    clearAria: 'Limpiar fecha y hora',
    prevMonth: 'Mes anterior',
    nextMonth: 'Mes siguiente',
    timeLabel: 'Hora',
    hourDec: 'Restar hora',
    hourLabel: 'Hora',
    hourInc: 'Sumar hora',
    minDec: 'Restar minutos',
    minLabel: 'Minutos',
    minInc: 'Sumar minutos',
    now: 'Ahora',
    plus1h: '+1h',
    tomorrow9: 'Mañana 09:00',
    clear: 'Limpiar',
    done: 'Listo',
  },
  pt: {
    placeholder: 'Selecionar data e hora',
    weekdays: ['Se', 'Te', 'Qu', 'Qu', 'Se', 'Sá', 'Do'],
    clearAria: 'Limpar data e hora',
    prevMonth: 'Mês anterior',
    nextMonth: 'Próximo mês',
    timeLabel: 'Hora',
    hourDec: 'Diminuir hora',
    hourLabel: 'Hora',
    hourInc: 'Aumentar hora',
    minDec: 'Diminuir minutos',
    minLabel: 'Minutos',
    minInc: 'Aumentar minutos',
    now: 'Agora',
    plus1h: '+1h',
    tomorrow9: 'Amanhã 09:00',
    clear: 'Limpar',
    done: 'OK',
  },
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function parseLocalValue(val: string): { year: number; month: number; day: number; hour: number; minute: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(val.trim())
  if (!m) return null
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
    hour: Math.min(23, Math.max(0, Number(m[4]))),
    minute: Math.min(59, Math.max(0, Number(m[5]))),
  }
}

function formatLocalValue(year: number, month: number, day: number, hour: number, minute: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`
}

export function SwissDateTimePicker({
  value,
  onChange,
  language = 'zh',
  placeholder,
  ariaLabel,
  disabled = false,
}: SwissDateTimePickerProps) {
  const dt = DT_I18N[language] || DT_I18N.en
  const effPlaceholder = placeholder || dt.placeholder
  const uid = useId()
  const parsed = useMemo(() => parseLocalValue(value), [value])
  const now = new Date()

  const [open, setOpen] = useState(false)
  const [popStyle, setPopStyle] = useState<CSSProperties | undefined>(undefined)
  const [viewYear, setViewYear] = useState(() => parsed?.year ?? now.getFullYear())
  const [viewMonth, setViewMonth] = useState(() => parsed?.month ?? now.getMonth())

  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && parsed) {
      setViewYear(parsed.year)
      setViewMonth(parsed.month)
    }
  }, [open, parsed])

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const popEl = popRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null
    if (popEl && typeof popEl.showPopover === 'function') {
      try {
        popEl.showPopover()
      } catch {
        /* ignore */
      }
    }
    const updatePos = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const popWidth = Math.min(284, window.innerWidth - 16)
      const popHeight = 365
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      const shouldFlip = spaceBelow < popHeight && spaceAbove > spaceBelow
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - popWidth - 8)
      setPopStyle(
        shouldFlip
          ? {
              position: 'fixed',
              left,
              top: 'auto',
              bottom: window.innerHeight - rect.top + 3,
              width: popWidth,
            }
          : {
              position: 'fixed',
              left,
              top: rect.bottom + 3,
              bottom: 'auto',
              width: popWidth,
            },
      )
    }
    updatePos()
    const onScroll = (e: Event) => {
      if (popRef.current?.contains(e.target as Node)) return
      updatePos()
    }
    window.addEventListener('resize', updatePos)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', onScroll, true)
      if (popEl && typeof popEl.hidePopover === 'function') {
        try {
          popEl.hidePopover()
        } catch {
          /* ignore */
        }
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  function toggleOpen() {
    if (disabled) return
    setOpen(v => !v)
  }

  function shiftMonth(delta: number) {
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  function pickDay(day: number) {
    const hour = parsed?.hour ?? now.getHours()
    const minute = parsed?.minute ?? Math.floor(now.getMinutes() / 5) * 5
    onChange(formatLocalValue(viewYear, viewMonth, day, hour, minute))
  }

  function updateTime(hour: number, minute: number) {
    const h = ((hour % 24) + 24) % 24
    const m = ((minute % 60) + 60) % 60
    const y = parsed?.year ?? viewYear
    const mo = parsed?.month ?? viewMonth
    const d = parsed?.day ?? now.getDate()
    onChange(formatLocalValue(y, mo, d, h, m))
  }

  function applyPreset(offsetMinutes: number | 'tomorrow9') {
    const d = new Date()
    if (offsetMinutes === 'tomorrow9') {
      d.setDate(d.getDate() + 1)
      d.setHours(9, 0, 0, 0)
    } else {
      d.setMinutes(d.getMinutes() + offsetMinutes)
    }
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    onChange(formatLocalValue(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()))
  }

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1)
    const startWeekday = (first.getDay() + 6) % 7 // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const list: Array<number | null> = []
    for (let i = 0; i < startWeekday; i++) list.push(null)
    for (let d = 1; d <= daysInMonth; d++) list.push(d)
    while (list.length % 7 !== 0) list.push(null)
    return list
  }, [viewYear, viewMonth])

  const todayY = now.getFullYear()
  const todayM = now.getMonth()
  const todayD = now.getDate()

  const displayText = parsed
    ? `${parsed.year}-${pad2(parsed.month + 1)}-${pad2(parsed.day)}  ${pad2(parsed.hour)}:${pad2(parsed.minute)}`
    : ''

  return (
    <div ref={wrapRef} className={`sw-dt${open ? ' is-open' : ''}`}>
      <div className="sw-dt-control">
        <button
          ref={triggerRef}
          type="button"
          className="sw-dt-trigger"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? `${uid}-panel` : undefined}
          aria-label={ariaLabel || effPlaceholder}
          onClick={toggleOpen}
        >
          <span className={`sw-dt-value${displayText ? '' : ' is-placeholder'}`}>
            {displayText || effPlaceholder}
          </span>
          <CalendarIcon size={14} className="sw-dt-icon" />
        </button>
        {value && !disabled && (
          <button
            type="button"
            className="sw-dt-clear"
            aria-label={dt.clearAria}
            title={dt.clearAria}
            onClick={e => {
              e.stopPropagation()
              onChange('')
            }}
          >
            <CloseIcon size={11} />
          </button>
        )}
      </div>

      {open && (
        <div
          ref={popRef}
          id={`${uid}-panel`}
          popover="manual"
          className="sw-dt-popover"
          style={popStyle}
          role="dialog"
          aria-label={ariaLabel || effPlaceholder}
        >
          <div className="sw-dt-head">
            <button type="button" className="sw-dt-nav" onClick={() => shiftMonth(-1)} aria-label={dt.prevMonth}>
              <ChevronLeftIcon size={12} />
            </button>
            <span className="sw-dt-month">
              {viewYear} / {pad2(viewMonth + 1)}
            </span>
            <button type="button" className="sw-dt-nav" onClick={() => shiftMonth(1)} aria-label={dt.nextMonth}>
              <ChevronRightIcon size={12} />
            </button>
          </div>

          <div className="sw-dt-weekdays" aria-hidden="true">
            {dt.weekdays.map((w, idx) => (
              <span key={`${w}-${idx}`}>{w}</span>
            ))}
          </div>

          <div className="sw-dt-grid">
            {cells.map((day, i) => {
              if (!day) return <span key={`e-${i}`} className="sw-dt-cell is-empty" />
              const isSelected = Boolean(
                parsed && parsed.year === viewYear && parsed.month === viewMonth && parsed.day === day,
              )
              const isToday = viewYear === todayY && viewMonth === todayM && day === todayD
              return (
                <button
                  key={day}
                  type="button"
                  className={`sw-dt-cell${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`}
                  onClick={() => pickDay(day)}
                >
                  {day}
                </button>
              )
            })}
          </div>

          <div className="sw-dt-time">
            <span className="sw-dt-time-label">{dt.timeLabel}</span>
            <div className="sw-dt-spinners">
              <div className="sw-dt-spin">
                <button
                  type="button"
                  onClick={() => updateTime((parsed?.hour ?? now.getHours()) - 1, parsed?.minute ?? 0)}
                  aria-label={dt.hourDec}
                >
                  −
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  aria-label={dt.hourLabel}
                  value={pad2(parsed?.hour ?? now.getHours())}
                  onChange={e => {
                    const n = parseInt(e.target.value.replace(/\D/g, ''), 10)
                    if (Number.isFinite(n)) updateTime(Math.min(23, n), parsed?.minute ?? 0)
                  }}
                />
                <button
                  type="button"
                  onClick={() => updateTime((parsed?.hour ?? now.getHours()) + 1, parsed?.minute ?? 0)}
                  aria-label={dt.hourInc}
                >
                  +
                </button>
              </div>
              <span className="sw-dt-colon">:</span>
              <div className="sw-dt-spin">
                <button
                  type="button"
                  onClick={() => updateTime(parsed?.hour ?? now.getHours(), (parsed?.minute ?? 0) - 5)}
                  aria-label={dt.minDec}
                >
                  −
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  aria-label={dt.minLabel}
                  value={pad2(parsed?.minute ?? 0)}
                  onChange={e => {
                    const n = parseInt(e.target.value.replace(/\D/g, ''), 10)
                    if (Number.isFinite(n)) updateTime(parsed?.hour ?? now.getHours(), Math.min(59, n))
                  }}
                />
                <button
                  type="button"
                  onClick={() => updateTime(parsed?.hour ?? now.getHours(), (parsed?.minute ?? 0) + 5)}
                  aria-label={dt.minInc}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="sw-dt-foot">
            <div className="sw-dt-presets">
              <button type="button" onClick={() => applyPreset(0)}>
                {dt.now}
              </button>
              <button type="button" onClick={() => applyPreset(60)}>
                {dt.plus1h}
              </button>
              <button type="button" onClick={() => applyPreset('tomorrow9')}>
                {dt.tomorrow9}
              </button>
            </div>
            <div className="sw-dt-done-row">
              {value && (
                <button
                  type="button"
                  className="sw-dt-foot-btn"
                  onClick={() => {
                    onChange('')
                    setOpen(false)
                  }}
                >
                  {dt.clear}
                </button>
              )}
              <button type="button" className="sw-dt-foot-btn is-primary" onClick={() => setOpen(false)}>
                {dt.done}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
