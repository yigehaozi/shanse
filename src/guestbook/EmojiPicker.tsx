import { useMemo, useState } from 'react'
import { CloseIcon } from '../components/SwissIcons'
import type { Language } from '../utils/languages'
import {
  EMOJI_PICKER_I18N,
  SWISS_EMOJI_GROUPS,
  TG_STICKER_GROUPS,
  getSwissEmojiLabel,
  type SwissEmojiGroup,
} from './swissEmojiLabels'
import {
  SWISS_EMOJI_LIST,
  SWISS_EMOJI_MAP,
  SWISS_PICKER_LIST,
  SwissEmojiGraphic,
  isImageSticker,
  type SwissEmojiDef,
} from './swissEmojis'
import './EmojiPicker.css'

interface PickerItem {
  value: string
  def: SwissEmojiDef
  name: string
  sticker: boolean
  searchText: string
}

const DEFAULT_PREVIEW_BY_TAB: Record<SwissEmojiGroup, string> = {
  faces: 'smile',
  stamps: 'heartbeat',
  capoo: 'capoo_01',
  chiikawa: 'chiikawa_01',
  maltese: 'maltese_01',
  peach: 'peach_01',
  shiba: 'shiba_01',
}

export default function EmojiPicker({
  language,
  onSelect,
}: {
  language: Language
  onSelect: (value: string) => void
}) {
  const copy = EMOJI_PICKER_I18N[language] ?? EMOJI_PICKER_I18N.en
  const [tab, setTab] = useState<SwissEmojiGroup>('faces')
  const [query, setQuery] = useState('')
  const [hovered, setHovered] = useState<PickerItem | null>(null)

  const allEntries: PickerItem[] = useMemo(
    () =>
      SWISS_EMOJI_LIST.map(def => {
        const name = getSwissEmojiLabel(def.code, language)
        const groupLabel = copy.tabs[def.group]
        const sticker = isImageSticker(def)
        const animHint = def.anim ? `${copy.animatedBadge} 动态 动效 动图 motion live anim tg 動く 모션` : ''
        return {
          value: `:${def.code}:`,
          def,
          name,
          sticker,
          searchText: `${def.code} ${name} ${def.zh} ${def.en} ${def.keywords} ${groupLabel} ${animHint}`.toLowerCase(),
        }
      }),
    [language, copy],
  )

  const pickerEntries: PickerItem[] = useMemo(() => {
    const curatedSet = new Set(SWISS_PICKER_LIST.map(e => e.code))
    return allEntries.filter(it => curatedSet.has(it.def.code))
  }, [allEntries])

  const trimmedQuery = query.trim().toLowerCase()
  const isStickerTab = !trimmedQuery && TG_STICKER_GROUPS.has(tab)

  const items: PickerItem[] = useMemo(() => {
    if (trimmedQuery) {
      return allEntries.filter(
        it => it.searchText.includes(trimmedQuery) || it.value.includes(trimmedQuery),
      )
    }
    return pickerEntries.filter(v => v.def.group === tab)
  }, [tab, trimmedQuery, allEntries, pickerEntries])

  const hasStickerInSearch = Boolean(trimmedQuery && items.some(it => it.sticker))
  const gridModeClass = isStickerTab
    ? ' is-sticker'
    : hasStickerInSearch
      ? ' is-mixed'
      : ''

  const previewDef =
    hovered?.def ??
    SWISS_EMOJI_MAP.get(DEFAULT_PREVIEW_BY_TAB[tab]) ??
    SWISS_PICKER_LIST[0]

  return (
    <div className="sw-emoji" role="dialog" aria-label={copy.title}>
      <div className="sw-emoji-head">
        <div className="sw-emoji-tabs" role="tablist" aria-label={copy.title}>
          {SWISS_EMOJI_GROUPS.map(id => {
            const active = !trimmedQuery && tab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`sw-emoji-tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  setQuery('')
                  setHovered(null)
                  setTab(id)
                }}
              >
                <span>{copy.tabs[id]}</span>
              </button>
            )
          })}
        </div>

        <div className="sw-emoji-search-row">
          <input
            type="text"
            inputMode="search"
            autoComplete="off"
            spellCheck={false}
            className="sw-emoji-search"
            value={query}
            placeholder={copy.searchPh}
            aria-label={copy.searchPh}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="sw-emoji-clear"
              aria-label={copy.searchPh}
              onClick={() => setQuery('')}
            >
              <CloseIcon size={11} />
            </button>
          )}
        </div>
      </div>

      <div
        className={`sw-emoji-grid${gridModeClass}`}
        role="listbox"
        aria-label={trimmedQuery ? copy.searchPh : copy.tabs[tab]}
      >
        {items.length === 0 ? (
          <div className="sw-emoji-empty">{copy.empty}</div>
        ) : (
          items.map(item => (
            <button
              key={item.def.code}
              type="button"
              role="option"
              aria-selected={hovered?.def.code === item.def.code}
              className={`sw-emoji-btn${item.sticker ? ' is-sticker' : ''}${item.def.anim ? ' is-animated' : ''}`}
              aria-label={item.name}
              onMouseEnter={() => setHovered(item)}
              onFocus={() => setHovered(item)}
              onClick={() => onSelect(`${item.value} `)}
            >
              <SwissEmojiGraphic
                item={item.def}
                size={item.sticker ? (hasStickerInSearch ? 46 : 58) : 25}
              />
              {!item.sticker && item.def.anim && <span className="sw-emoji-live-pip" aria-hidden="true" />}
            </button>
          ))
        )}
      </div>

      <div className="sw-emoji-foot">
        <div className="sw-emoji-foot-left">
          <span className={`sw-emoji-preview${isImageSticker(previewDef) ? ' is-sticker' : ''}`}>
            <SwissEmojiGraphic item={previewDef} size={isImageSticker(previewDef) ? 24 : 20} />
          </span>
          <span className="sw-emoji-name">
            {hovered ? hovered.name : trimmedQuery ? copy.title : copy.tabs[tab]}
          </span>
          {(hovered?.def.anim || (!hovered && isStickerTab)) && (
            <span className="sw-emoji-live-tag">{copy.animatedBadge}</span>
          )}
        </div>
        <span className="sw-emoji-code">
          {hovered ? hovered.value : copy.countUnit(items.length)}
        </span>
      </div>
    </div>
  )
}
