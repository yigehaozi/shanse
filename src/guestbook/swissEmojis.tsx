import type { ReactNode } from 'react'
import type { Language } from '../utils/languages'
import { getSwissEmojiLabel, type SwissEmojiGroup } from './swissEmojiLabels'
import { TG_STICKER_LIST } from './tgStickers'

export type { SwissEmojiGroup }

export type SwissEmojiAnim =
  | 'webp'
  | 'heartbeat'
  | 'spin'
  | 'wave'
  | 'nod'
  | 'shake'
  | 'gear'
  | 'radar'
  | 'liftoff'
  | 'blaze'
  | 'typing'
  | 'bell'
  | 'coinflip'
  | 'confetti'
  | 'zzz'
  | 'drip'
  | 'hypno'
  | 'flash'
  | 'equalizer'
  | 'siren'
  | 'bounce'
  | 'tear'
  | 'rofl'
  | 'flutter'
  | 'ear'
  | 'spout'
  | 'flap'
  | 'cursor'
  | 'crawl'
  | 'led'
  | 'signal'
  | 'compass'
  | 'bubble'
  | 'steam'
  | 'rain'
  | 'twinkle'

export interface SwissEmojiDef {
  code: string
  zh: string
  en: string
  keywords: string
  group: SwissEmojiGroup
  anim?: SwissEmojiAnim
  svgInner?: string
  src?: string
  pickerHidden?: boolean
}

type RawSwissVectorDef = {
  code: string
  zh: string
  en: string
  keywords: string
  group: 'faces' | 'motion' | 'stamps' | 'pets' | 'geek' | 'life'
  anim?: Exclude<SwissEmojiAnim, 'webp'>
  svgInner: string
}

/** Shared shortcode regexes across guestbook, blog markdown, circle comments & TipTap editor */
export const SWISS_EMOJI_TOKEN_RE = /:([a-z0-9_]{2,20}):/g
export const SWISS_EMOJI_SPLIT_RE = /(:[a-z0-9_]{2,20}:)/g
export const SWISS_EMOJI_EXACT_RE = /^:([a-z0-9_]{2,20}):$/

/**
 * 120 Original Swiss Industrial 2-Tone Geometric Vector Expressions.
 * Streamlined into 2 curated picker tabs (20 Faces + 20 Stamps) alongside 5 animated TG sticker packs,
 * while retaining all 120 legacy codes in SWISS_EMOJI_MAP for 100% backward compatibility & search.
 */
const RAW_SWISS_VECTOR_LIST: readonly RawSwissVectorDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. FACES · 表情 (20 — 12 legacy preserved + 8 new)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'smile',
    zh: '微笑',
    en: 'Smile',
    keywords: '微笑 开心 smile ok',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7" y="8" width="2.4" height="3.2" fill="currentColor"/>' +
      '<rect x="14.6" y="8" width="2.4" height="3.2" fill="currentColor"/>' +
      '<rect x="4.5" y="13" width="2.4" height="1.6" fill="var(--accent)"/>' +
      '<rect x="17.1" y="13" width="2.4" height="1.6" fill="var(--accent)"/>' +
      '<path d="M8 14.5C9.2 16.5 14.8 16.5 16 14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'happy',
    zh: '大笑',
    en: 'Grin',
    keywords: '大笑 开心 哈哈 happy laugh',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.5 10L8.5 7.8L10.5 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M13.5 10L15.5 7.8L17.5 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M7 13.5H17V15.5C17 17.5 15 18.5 12 18.5C9 18.5 7 17.5 7 15.5V13.5Z" fill="var(--accent)"/>',
  },
  {
    code: 'wink',
    zh: '眨眼',
    en: 'Wink',
    keywords: '眨眼 调皮 wink',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7" y="8" width="2.5" height="3.5" fill="currentColor"/>' +
      '<path d="M13.8 9.6H17.5" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="square"/>' +
      '<path d="M8.2 14.8C9.8 16.6 14.2 16.6 15.8 14.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'cool',
    zh: '酷炫',
    en: 'Cool',
    keywords: '酷 墨镜 cool shades',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="7" width="6.5" height="4.8" fill="currentColor"/>' +
      '<rect x="13" y="7" width="6.5" height="4.8" fill="currentColor"/>' +
      '<rect x="11" y="8.4" width="2" height="1.8" fill="var(--accent)"/>' +
      '<rect x="5.8" y="8.2" width="2.2" height="1.2" fill="var(--accent)"/>' +
      '<path d="M8.5 15.8H15.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'think',
    zh: '思考',
    en: 'Think',
    keywords: '思考 疑问 think hmm',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.5 7.2L10 8.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="7.4" y="9.8" width="2.2" height="2.4" fill="currentColor"/>' +
      '<rect x="14.4" y="8.8" width="2.2" height="2.4" fill="currentColor"/>' +
      '<path d="M9 16H14.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="17" y="4.5" width="2.5" height="2.5" fill="var(--accent)"/>',
  },
  {
    code: 'love',
    zh: '心动',
    en: 'Adore',
    keywords: '喜欢 心动 爱 love adore',
    group: 'faces',
    anim: 'twinkle',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<g class="emj-a">' +
      '<polygon points="8.5,6.8 11,9.3 8.5,11.8 6,9.3" fill="var(--accent)"/>' +
      '<polygon points="15.5,6.8 18,9.3 15.5,11.8 13,9.3" fill="var(--accent)"/>' +
      '</g>' +
      '<path d="M8 15C9.4 17 14.6 17 16 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'wow',
    zh: '惊叹',
    en: 'Whoa',
    keywords: '惊讶 哇 wow whoa',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7" y="7.5" width="2.6" height="2.6" fill="currentColor"/>' +
      '<rect x="14.4" y="7.5" width="2.6" height="2.6" fill="currentColor"/>' +
      '<rect x="9.5" y="13" width="5" height="5" fill="none" stroke="var(--accent)" stroke-width="2"/>',
  },
  {
    code: 'sweat',
    zh: '汗颜',
    en: 'Sweat',
    keywords: '流汗 尴尬 sweat lol',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6.8" y="9" width="2.4" height="2.4" fill="currentColor"/>' +
      '<rect x="13.4" y="9" width="2.4" height="2.4" fill="currentColor"/>' +
      '<path d="M17.8 5.2L19.6 8.5H16L17.8 5.2Z" fill="var(--accent)"/>' +
      '<path d="M8 15.8H14.8" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'shy',
    zh: '害羞',
    en: 'Blush',
    keywords: '害羞 脸红 shy blush',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.6 10.2C7.4 8.6 9.4 8.6 10.2 10.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M13.8 10.2C14.6 8.6 16.6 8.6 17.4 10.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="5" y="12.6" width="3.8" height="2" fill="var(--accent)"/>' +
      '<rect x="15.2" y="12.6" width="3.8" height="2" fill="var(--accent)"/>' +
      '<path d="M10.2 16H13.8" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'salute',
    zh: '致敬',
    en: 'Salute',
    keywords: '致敬 敬礼 salute respect',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M13 6.2H19.5" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="square"/>' +
      '<rect x="7" y="9.4" width="2.4" height="2.8" fill="currentColor"/>' +
      '<rect x="14.2" y="9.4" width="2.4" height="2.8" fill="currentColor"/>' +
      '<path d="M8.5 15.8H15.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'cat',
    zh: '猫咪',
    en: 'Cat',
    keywords: '猫 喵 cat meow',
    group: 'faces',
    svgInner:
      '<path d="M3 20V5L8.5 9H15.5L21 5V20H3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="7.5" y="12" width="2.2" height="2.6" fill="currentColor"/>' +
      '<rect x="14.3" y="12" width="2.2" height="2.6" fill="currentColor"/>' +
      '<rect x="10.9" y="15.2" width="2.2" height="2.2" fill="var(--accent)"/>',
  },
  {
    code: 'ghost',
    zh: '摸鱼',
    en: 'Ghost',
    keywords: '幽灵 摸鱼 路过 ghost',
    group: 'faces',
    svgInner:
      '<path d="M4 21V9C4 4.8 7.6 2.5 12 2.5C16.4 2.5 20 4.8 20 9V21L17 18.5L14.5 21L12 18.5L9.5 21L7 18.5L4 21Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.2" y="9" width="2.4" height="3.2" fill="var(--accent)"/>' +
      '<rect x="13.4" y="9" width="2.4" height="3.2" fill="var(--accent)"/>',
  },
  {
    code: 'rofl',
    zh: '笑哭',
    en: 'ROFL',
    keywords: '笑哭 爆笑 哈哈 haha rofl lol joy',
    group: 'faces',
    anim: 'rofl',
    svgInner:
      '<g class="emj-a">' +
      '<rect x="2.5" y="2.5" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.4 8.2L9.6 9.8L6.4 11.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>' +
      '<path d="M17.6 8.2L14.4 9.8L17.6 11.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>' +
      '<polygon points="4.2,11.6 6.2,13.6 4.2,15.4 2.4,13.6" fill="var(--accent)"/>' +
      '<polygon points="19.8,11.6 21.6,13.6 19.8,15.4 17.8,13.6" fill="var(--accent)"/>' +
      '<path d="M7.5 14H16.5V16C16.5 17.8 14.5 18.8 12 18.8C9.5 18.8 7.5 17.8 7.5 16V14Z" fill="currentColor"/>' +
      '</g>',
  },
  {
    code: 'cry',
    zh: '泪目',
    en: 'Tearful',
    keywords: '哭 泪目 感动 伤心 cry sad tear',
    group: 'faces',
    anim: 'tear',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.4 9.2H10.2M13.8 9.2H17.6" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect class="emj-a" x="7.4" y="11.2" width="2" height="5.4" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="14.6" y="11.2" width="2" height="5.4" fill="var(--accent)"/>' +
      '<path d="M9.6 17.6C10.8 16.4 13.2 16.4 14.4 17.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',
  },
  {
    code: 'angry',
    zh: '生气',
    en: 'Angry',
    keywords: '生气 愤怒 怒火 angry mad rage',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.2 7.2L10.4 9.4M17.8 7.2L13.6 9.4" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="7.4" y="10.4" width="2.4" height="2.4" fill="currentColor"/>' +
      '<rect x="14.2" y="10.4" width="2.4" height="2.4" fill="currentColor"/>' +
      '<path d="M8.2 17.2L10.2 15.4H13.8L15.8 17.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M16.5 4.4V7.2M15.1 5.8H17.9" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square"/>',
  },
  {
    code: 'sleep',
    zh: '犯困',
    en: 'Sleepy',
    keywords: '困 睡觉 晚安 sleep tired',
    group: 'faces',
    svgInner:
      '<rect x="2" y="3" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6 11.4H10M13 11.4H17" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="10.2" y="15.2" width="2.8" height="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M16.5 3H21.2L16.8 7.4H21.5" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter"/>',
  },
  {
    code: 'dizzy',
    zh: '晕了',
    en: 'Dizzy',
    keywords: '晕 崩溃 迷糊 dizzy ko',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.5 7.5L10.3 11.3M10.3 7.5L6.5 11.3M13.7 7.5L17.5 11.3M17.5 7.5L13.7 11.3" stroke="var(--accent)" stroke-width="1.9" stroke-linecap="square"/>' +
      '<path d="M7.2 16.4L9.6 14.6L12 16.4L14.4 14.6L16.8 16.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"/>',
  },
  {
    code: 'smirk',
    zh: '坏笑',
    en: 'Smirk',
    keywords: '坏笑 得意 邪魅 smirk sly',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.4 7.6H10.2M13.6 8.2L17.6 6.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="8.2" y="9.8" width="2.4" height="2.6" fill="currentColor"/>' +
      '<rect x="15.2" y="9.8" width="2.4" height="2.6" fill="currentColor"/>' +
      '<path d="M8.5 16.2C11.4 16.5 14.6 15.8 16.6 13.8" fill="none" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="square"/>',
  },
  {
    code: 'stare',
    zh: '无语',
    en: 'Deadpan',
    keywords: '无语 盯 死鱼眼 沉默 stare meh',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6 8.4H10.5M13.5 8.4H18" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="7.8" y="9.4" width="2.4" height="2.2" fill="var(--accent)"/>' +
      '<rect x="15.3" y="9.4" width="2.4" height="2.2" fill="var(--accent)"/>' +
      '<line x1="7.5" y1="16.2" x2="16.5" y2="16.2" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'plead',
    zh: '委屈',
    en: 'Plead',
    keywords: '委屈 拜托 可怜 卖萌 plead uwu',
    group: 'faces',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.2 7.8L9.6 6.4M17.8 7.8L14.4 6.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="6.4" y="9.2" width="3.8" height="3.8" fill="currentColor"/>' +
      '<rect x="13.8" y="9.2" width="3.8" height="3.8" fill="currentColor"/>' +
      '<rect x="7.2" y="10" width="1.4" height="1.4" fill="var(--accent)"/>' +
      '<rect x="14.6" y="10" width="1.4" height="1.4" fill="var(--accent)"/>' +
      '<path d="M9.6 16.8C10.8 15.5 13.2 15.5 14.4 16.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. MOTION · 动效 (20 — 100% animated multi-part vector expressions)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'heartbeat',
    zh: '心跳',
    en: 'Heartbeat',
    keywords: '心跳 脉冲 喜欢 动效 heartbeat pulse love',
    group: 'motion',
    anim: 'heartbeat',
    svgInner:
      '<rect class="emj-b" x="3.5" y="3.5" width="17" height="17" fill="none" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="3 2"/>' +
      '<path class="emj-a" d="M12 19L5.2 12.2V8.2L7.8 5.8H10.2L12 7.8L13.8 5.8H16.2L18.8 8.2V12.2L12 19Z" fill="var(--accent)"/>',
  },
  {
    code: 'spinstar',
    zh: '旋星',
    en: 'Spin Star',
    keywords: '星星 旋转 闪耀 动效 spin star shine',
    group: 'motion',
    anim: 'spin',
    svgInner:
      '<polygon class="emj-a" points="12,2.2 14.6,9.4 21.8,12 14.6,14.6 12,21.8 9.4,14.6 2.2,12 9.4,9.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<polygon class="emj-b" points="12,7.2 13.8,10.2 16.8,12 13.8,13.8 12,16.8 10.2,13.8 7.2,12 10.2,10.2" fill="var(--accent)"/>',
  },
  {
    code: 'wave',
    zh: '招手',
    en: 'Wave',
    keywords: '招手 挥手 你好 拜拜 动效 wave hello hi bye',
    group: 'motion',
    anim: 'wave',
    svgInner:
      '<g class="emj-b">' +
      '<path d="M4 5.5L6.2 7.5M19.8 5.5L17.6 7.5" stroke="var(--accent)" stroke-width="1.9" stroke-linecap="square"/>' +
      '</g>' +
      '<g class="emj-a">' +
      '<path d="M8.5 20.5V12.5L7 10.5V6.5H9.2V10.5H10.8V4.5H13.2V10.5H14.8V5.5H17V13.8L15.2 20.5H8.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="10.4" y="14.2" width="3.2" height="3.2" fill="var(--accent)"/>' +
      '</g>',
  },
  {
    code: 'nod',
    zh: '点头',
    en: 'Nod Yes',
    keywords: '点头 同意 认可 对的 动效 nod yes agree',
    group: 'motion',
    anim: 'nod',
    svgInner:
      '<g class="emj-a">' +
      '<rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7.4" y="8.6" width="2.4" height="3" fill="currentColor"/>' +
      '<rect x="14.2" y="8.6" width="2.4" height="3" fill="currentColor"/>' +
      '<path d="M8.2 14.8L11 17.2L16.2 12.6" fill="none" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"/>' +
      '</g>',
  },
  {
    code: 'shake',
    zh: '摇头',
    en: 'Shake No',
    keywords: '摇头 不行 拒绝 否定 动效 shake no nope',
    group: 'motion',
    anim: 'shake',
    svgInner:
      '<g class="emj-a">' +
      '<rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7.4" y="8.4" width="2.4" height="2.6" fill="currentColor"/>' +
      '<rect x="14.2" y="8.4" width="2.4" height="2.6" fill="currentColor"/>' +
      '<path d="M9.4 13.8L14.6 18.2M14.6 13.8L9.4 18.2" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '</g>',
  },
  {
    code: 'gear',
    zh: '运转',
    en: 'Running',
    keywords: '齿轮 运转 加载 施工 动效 gear loading work',
    group: 'motion',
    anim: 'gear',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M10.4 2.5H13.6V5.1L15.4 5.9L17.3 4.1L19.9 6.7L18.1 8.6L18.9 10.4H21.5V13.6H18.9L18.1 15.4L19.9 17.3L17.3 19.9L15.4 18.1L13.6 18.9V21.5H10.4V18.9L8.6 18.1L6.7 19.9L4.1 17.3L5.9 15.4L5.1 13.6H2.5V10.4H5.1L5.9 8.6L4.1 6.7L6.7 4.1L8.6 5.9L10.4 5.1V2.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="miter"/>' +
      '<rect x="9.5" y="9.5" width="5" height="5" fill="var(--accent)"/>' +
      '</g>',
  },
  {
    code: 'radar',
    zh: '雷达',
    en: 'Radar',
    keywords: '雷达 扫描 侦查 盯上 动效 radar scan',
    group: 'motion',
    anim: 'radar',
    svgInner:
      '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.45"/>' +
      '<line class="emj-a" x1="12" y1="12" x2="12" y2="3.2" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<rect class="emj-b" x="15.2" y="7.2" width="2.6" height="2.6" fill="var(--accent)"/>' +
      '<rect x="11" y="11" width="2" height="2" fill="currentColor"/>',
  },
  {
    code: 'liftoff',
    zh: '升空',
    en: 'Liftoff',
    keywords: '火箭 升空 发射 起飞 动效 liftoff rocket launch',
    group: 'motion',
    anim: 'liftoff',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M12 2.2L16.8 7.8V15.4H7.2V7.8L12 2.2Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="10.4" y="8.2" width="3.2" height="3.2" fill="var(--accent)"/>' +
      '<path d="M7.2 12L3.8 15.4H7.2M16.8 12L20.2 15.4H16.8" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '</g>' +
      '<polygon class="emj-b" points="9.6,17.2 12,22.4 14.4,17.2" fill="var(--accent)"/>',
  },
  {
    code: 'blaze',
    zh: '燃爆',
    en: 'Blaze',
    keywords: '燃爆 火焰 爆火 太强 动效 blaze fire hot lit',
    group: 'motion',
    anim: 'blaze',
    svgInner:
      '<path class="emj-a" d="M12 2.2L19 10.4V16.6L15 21.5H9L5 16.6V11.2L8.4 7.4L9.8 9.6L12 2.2Z" fill="var(--accent)"/>' +
      '<polygon class="emj-b" points="12,10.5 15.2,15.6 12,19.4 8.8,15.6" fill="currentColor"/>',
  },
  {
    code: 'typing',
    zh: '输入中',
    en: 'Typing',
    keywords: '输入 正在打字 省略号 吃瓜 等待 动效 typing dots wait',
    group: 'motion',
    anim: 'typing',
    svgInner:
      '<path d="M2.5 4.5H21.5V17.5H11L6.5 21V17.5H2.5V4.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect class="emj-a" x="6.5" y="9.8" width="2.6" height="2.6" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="10.7" y="9.8" width="2.6" height="2.6" fill="var(--accent)"/>' +
      '<rect class="emj-c" x="14.9" y="9.8" width="2.6" height="2.6" fill="var(--accent)"/>',
  },
  {
    code: 'bell',
    zh: '敲铃',
    en: 'Ring Bell',
    keywords: '铃铛 提醒 敲重点 通知 动效 bell ring notify',
    group: 'motion',
    anim: 'bell',
    svgInner:
      '<g class="emj-b">' +
      '<path d="M3.2 8.2L5 9.8M20.8 8.2L19 9.8" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '</g>' +
      '<g class="emj-a">' +
      '<path d="M12 3V5M7 10C7 6.8 9.2 5 12 5C14.8 5 17 6.8 17 10V15.5L19 17.5H5L7 15.5V10Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="10.4" y="19" width="3.2" height="2.4" fill="var(--accent)"/>' +
      '</g>',
  },
  {
    code: 'coinflip',
    zh: '翻币',
    en: 'Coin Flip',
    keywords: '硬币 山石 翻币 运气 动效 coin flip money',
    group: 'motion',
    anim: 'coinflip',
    svgInner:
      '<g class="emj-a">' +
      '<polygon points="12,2.5 19.5,7.2 19.5,16.8 12,21.5 4.5,16.8 4.5,7.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<polygon points="12,7 16,12 12,17 8,12" fill="var(--accent)"/>' +
      '</g>' +
      '<rect class="emj-b" x="18.2" y="3.2" width="2.6" height="2.6" fill="var(--accent)"/>',
  },
  {
    code: 'confetti',
    zh: '撒花',
    en: 'Confetti',
    keywords: '撒花 礼炮 庆祝 恭喜 动效 confetti party celebrate',
    group: 'motion',
    anim: 'confetti',
    svgInner:
      '<polygon class="emj-a" points="3.5,20.5 8.8,9 15,15.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect class="emj-b" x="12.5" y="3.2" width="3" height="3" fill="var(--accent)"/>' +
      '<rect class="emj-c" x="18" y="8" width="3" height="3" fill="currentColor"/>' +
      '<rect class="emj-d" x="16.8" y="15" width="2.8" height="2.8" fill="var(--accent)"/>',
  },
  {
    code: 'zzz',
    zh: '酣睡',
    en: 'Snooze',
    keywords: '睡觉 晚安 摸鱼 躺平 动效 zzz sleep snooze',
    group: 'motion',
    anim: 'zzz',
    svgInner:
      '<path class="emj-a" d="M3.5 14.5H9.5L3.8 20.2H9.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>' +
      '<path class="emj-b" d="M9.6 8.8H14.8L9.8 13.8H15" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>' +
      '<path class="emj-c" d="M15.4 3.5H20.2L15.6 8H20.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" stroke-linejoin="miter"/>',
  },
  {
    code: 'drip',
    zh: '瀑布汗',
    en: 'Sweat Drop',
    keywords: '瀑布汗 尴尬 无奈 动效 sweat drip awkward',
    group: 'motion',
    anim: 'drip',
    svgInner:
      '<rect x="2" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6.5" y="9.5" width="2.2" height="2.2" fill="currentColor"/>' +
      '<rect x="12.5" y="9.5" width="2.2" height="2.2" fill="currentColor"/>' +
      '<path d="M7.4 16H14" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path class="emj-a" d="M19.8 4L22 8.2H17.6L19.8 4Z" fill="var(--accent)"/>',
  },
  {
    code: 'hypno',
    zh: '眼冒金星',
    en: 'Hypno',
    keywords: '晕 眼冒金星 眩晕 离谱 动效 hypno dizzy',
    group: 'motion',
    anim: 'hypno',
    svgInner:
      '<rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<polygon class="emj-a" points="8.4,6.8 10.8,9.2 8.4,11.6 6,9.2" fill="none" stroke="var(--accent)" stroke-width="1.8"/>' +
      '<polygon class="emj-b" points="15.6,6.8 18,9.2 15.6,11.6 13.2,9.2" fill="none" stroke="var(--accent)" stroke-width="1.8"/>' +
      '<path d="M8.2 16.2L10.8 14.8L13.2 16.2L15.8 14.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>',
  },
  {
    code: 'flashbulb',
    zh: '灵光一闪',
    en: 'Eureka',
    keywords: '灵光 想法 顿悟 灯泡 动效 eureka idea flash bulb',
    group: 'motion',
    anim: 'flash',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M12 1.8V4.2M4.4 4.8L6.2 6.6M19.6 4.8L17.8 6.6" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '</g>' +
      '<path d="M8 16.4L6.5 11.8V8.8L9.2 6.2H14.8L17.5 8.8V11.8L16 16.4H8Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect class="emj-b" x="10.4" y="9.8" width="3.2" height="3.2" fill="var(--accent)"/>' +
      '<rect x="9" y="19" width="6" height="2.4" fill="currentColor"/>',
  },
  {
    code: 'equalizer',
    zh: '音浪',
    en: 'Beats',
    keywords: '音乐 节奏 音浪 嗨 动效 music beats audio eq',
    group: 'motion',
    anim: 'equalizer',
    svgInner:
      '<line x1="2.5" y1="20.5" x2="21.5" y2="20.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect class="emj-a" x="4" y="8" width="3" height="11" fill="currentColor"/>' +
      '<rect class="emj-b" x="8.8" y="4" width="3" height="15" fill="var(--accent)"/>' +
      '<rect class="emj-c" x="13.6" y="7" width="3" height="12" fill="currentColor"/>' +
      '<rect class="emj-d" x="18.4" y="10" width="2.8" height="9" fill="var(--accent)"/>',
  },
  {
    code: 'siren',
    zh: '警报',
    en: 'Alert',
    keywords: '警报 高能 警告 注意 动效 siren alert warning',
    group: 'motion',
    anim: 'siren',
    svgInner:
      '<g class="emj-b">' +
      '<path d="M12 2V4.5M4.5 5.5L6.5 7.5M19.5 5.5L17.5 7.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '</g>' +
      '<path class="emj-a" d="M7.5 16.5V10.5L10 7.5H14L16.5 10.5V16.5H7.5Z" fill="var(--accent)"/>' +
      '<rect x="4.5" y="16.8" width="15" height="3.8" fill="none" stroke="currentColor" stroke-width="2"/>',
  },
  {
    code: 'bounce',
    zh: '弹跳',
    en: 'Bounce',
    keywords: '弹跳 活力 蹦跶 开心 动效 bounce jump energy',
    group: 'motion',
    anim: 'bounce',
    svgInner:
      '<g class="emj-a">' +
      '<rect x="6.5" y="5" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="9.6" y="8.2" width="4.8" height="4.8" fill="var(--accent)"/>' +
      '</g>' +
      '<rect class="emj-b" x="6" y="19.8" width="12" height="2" fill="currentColor" fill-opacity="0.45"/>',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. STAMPS · 贴纸 (20 — 12 legacy preserved + 8 new)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'like',
    zh: '点赞',
    en: 'Upvote',
    keywords: '赞 点赞 棒 thumbs up like',
    group: 'stamps',
    svgInner:
      '<rect x="2.5" y="10.5" width="4.5" height="10" fill="var(--accent)"/>' +
      '<path d="M9 10.5L12.5 3.5H15V9.5H20.5L19 20.5H9V10.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>',
  },
  {
    code: 'clap',
    zh: '鼓掌',
    en: 'Clap',
    keywords: '鼓掌 精彩 厉害 clap bravo',
    group: 'stamps',
    svgInner:
      '<path d="M12 2.5V5.5M6.5 4.2L8.3 6.5M17.5 4.2L15.7 6.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M5 14L10.5 8.5L14 12L17 9L20 12L13 19.5L8.5 19.5L5 14Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>',
  },
  {
    code: 'heart',
    zh: '红心',
    en: 'Heart',
    keywords: '爱心 喜欢 收藏 heart love',
    group: 'stamps',
    svgInner:
      '<path d="M12 20.5L3 11.5V6.5L6.5 3.5H9.5L12 6.2L14.5 3.5H17.5L21 6.5V11.5L12 20.5Z" fill="var(--accent)"/>',
  },
  {
    code: 'fire',
    zh: '火热',
    en: 'Fire',
    keywords: '火 热 强 fire hot',
    group: 'stamps',
    svgInner:
      '<path d="M12 2L19 10.5V16.5L15 21.5H9L5 16.5V11.5L8.5 7.5L10 9.8L12 2Z" fill="var(--accent)"/>' +
      '<polygon points="12,11 15,15.5 12,19 9,15.5" fill="currentColor"/>',
  },
  {
    code: 'spark',
    zh: '闪亮',
    en: 'Spark',
    keywords: '闪亮 精致 星标 spark star',
    group: 'stamps',
    svgInner:
      '<polygon points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2" fill="var(--accent)"/>' +
      '<rect x="10.5" y="10.5" width="3" height="3" fill="currentColor"/>',
  },
  {
    code: 'idea',
    zh: '灵感',
    en: 'Idea',
    keywords: '灵感 想法 灯泡 idea bulb',
    group: 'stamps',
    svgInner:
      '<path d="M7 15.5L5 10.5V6.5L8.5 3H15.5L19 6.5V10.5L17 15.5H7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.5" y="18.2" width="7" height="2.4" fill="currentColor"/>' +
      '<path d="M12 7.5V12.5M9.5 10H14.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'coffee',
    zh: '咖啡',
    en: 'Coffee',
    keywords: '咖啡 喝茶 提神 coffee tea',
    group: 'stamps',
    svgInner:
      '<path d="M8 3V6M12 2.5V6" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="3.5" y="8.5" width="13" height="11" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M16.5 10.5H20V16H16.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<line x1="2.5" y1="21.5" x2="18.5" y2="21.5" stroke="currentColor" stroke-width="2"/>',
  },
  {
    code: 'rocket',
    zh: '起飞',
    en: 'Launch',
    keywords: '火箭 起飞 上线 rocket launch',
    group: 'stamps',
    svgInner:
      '<path d="M12 2.5L17 8.5V16.5H7V8.5L12 2.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="10.4" y="9" width="3.2" height="3.2" fill="var(--accent)"/>' +
      '<path d="M7 13L3.5 16.5H7M17 13L20.5 16.5H17" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M10 19L12 22.5L14 19H10Z" fill="var(--accent)"/>',
  },
  {
    code: 'party',
    zh: '庆祝',
    en: 'Party',
    keywords: '庆祝 恭喜 礼花 party tada',
    group: 'stamps',
    svgInner:
      '<polygon points="3.5,20.5 9,8.5 15.5,15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="13" y="3.5" width="3" height="3" fill="var(--accent)"/>' +
      '<rect x="18" y="8.5" width="3" height="3" fill="currentColor"/>' +
      '<rect x="17" y="15.5" width="2.6" height="2.6" fill="var(--accent)"/>',
  },
  {
    code: 'code',
    zh: '代码',
    en: 'Code',
    keywords: '代码 开发 编程 code dev',
    group: 'stamps',
    svgInner:
      '<rect x="2" y="3.5" width="20" height="17" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M9 9.5L6 12L9 14.5M15 9.5L18 12L15 14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path d="M13 8.5L11 15.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'eyes',
    zh: '围观',
    en: 'Eyes',
    keywords: '围观 关注 看 eyes look',
    group: 'stamps',
    svgInner:
      '<rect x="2" y="5" width="9" height="14" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="13" y="5" width="9" height="14" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6" y="10" width="3.5" height="4.5" fill="var(--accent)"/>' +
      '<rect x="17" y="10" width="3.5" height="4.5" fill="var(--accent)"/>',
  },
  {
    code: 'bolt',
    zh: '闪电',
    en: 'Bolt',
    keywords: '闪电 极速 高效 bolt zap fast',
    group: 'stamps',
    svgInner:
      '<polygon points="13.5,2 4.5,13.5 11,13.5 9.5,22 19.5,10 13,10" fill="var(--accent)"/>',
  },
  {
    code: 'ok',
    zh: '没问题',
    en: 'Approved',
    keywords: '没问题 好的 通过 收到 ok good approved',
    group: 'stamps',
    svgInner:
      '<rect x="2.5" y="2.5" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.8 12.2L10.4 15.8L17.4 8.4" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"/>',
  },
  {
    code: 'peace',
    zh: '比耶',
    en: 'Peace',
    keywords: '耶 胜利 剪刀手 peace victory yeah',
    group: 'stamps',
    svgInner:
      '<path d="M7.5 21V12.5L6.5 4.2H9.2L11 11.2H13L14.8 4.2H17.5L16.5 12.5V21H7.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="9.5" y="14.5" width="5" height="3.2" fill="var(--accent)"/>',
  },
  {
    code: 'fist',
    zh: '加油',
    en: 'Cheer',
    keywords: '加油 冲 拳头 必胜 fist cheer power',
    group: 'stamps',
    svgInner:
      '<path d="M12 2V4.5M5.5 4L7.2 5.8M18.5 4L16.8 5.8" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<rect x="5" y="8" width="14" height="10" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M8.5 8V13M12 8V13M15.5 8V13" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="7.5" y="18" width="9" height="3.2" fill="var(--accent)"/>',
  },
  {
    code: 'pray',
    zh: '拜托',
    en: 'Thanks',
    keywords: '拜托 感谢 谢谢 祈祷 pray thanks please',
    group: 'stamps',
    svgInner:
      '<path d="M12 2.2V4.8M6.2 4.2L7.8 6.2M17.8 4.2L16.2 6.2" stroke="var(--accent)" stroke-width="1.9" stroke-linecap="square"/>' +
      '<polygon points="11.2,7.5 6,16.5 11.2,20.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<polygon points="12.8,7.5 18,16.5 12.8,20.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>',
  },
  {
    code: 'crown',
    zh: '皇冠',
    en: 'Crown',
    keywords: '皇冠 王者 大佬 尊贵 crown king queen',
    group: 'stamps',
    anim: 'twinkle',
    svgInner:
      '<polygon points="2.5,18.5 3.8,7.5 8.5,12 12,5 15.5,12 20.2,7.5 21.5,18.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="3" y="19.2" width="18" height="2.4" fill="currentColor"/>' +
      '<rect class="emj-a" x="10.4" y="13.2" width="3.2" height="3.2" fill="var(--accent)"/>',
  },
  {
    code: 'trophy',
    zh: '奖杯',
    en: 'Trophy',
    keywords: '奖杯 冠军 第一 荣誉 trophy win champ',
    group: 'stamps',
    svgInner:
      '<path d="M6.5 4H17.5V11C17.5 14 15 16 12 16C9 16 6.5 14 6.5 11V4Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6.5 6H3.2V10.5H6.5M17.5 6H20.8V10.5H17.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M12 16V20M8 20.5H16" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<polygon points="12,7 13.4,10 12,13 10.6,10" fill="var(--accent)"/>',
  },
  {
    code: 'flag',
    zh: '立旗',
    en: 'Flag',
    keywords: '立旗 目标 打卡 flag goal',
    group: 'stamps',
    anim: 'flutter',
    svgInner:
      '<line x1="5.5" y1="3" x2="5.5" y2="21.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>' +
      '<polygon class="emj-a" points="7.5,4 20.5,4 17.5,8.8 20.5,13.5 7.5,13.5" fill="var(--accent)"/>',
  },
  {
    code: 'seal',
    zh: '盖章',
    en: 'Verified',
    keywords: '盖章 印章 认证 极好 seal stamp verified',
    group: 'stamps',
    svgInner:
      '<rect x="2.5" y="2.5" width="19" height="19" fill="none" stroke="var(--accent)" stroke-width="2"/>' +
      '<rect x="5.5" y="5.5" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M8.4 12.2L11 14.8L15.8 9.4" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"/>',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. PETS · 萌宠 (20 — bespoke geometric creatures, 5 animated)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'shiba',
    zh: '柴犬',
    en: 'Shiba',
    keywords: '柴犬 狗 汪 萌宠 shiba dog doge',
    group: 'pets',
    svgInner:
      '<polygon points="4,10.5 4.8,3.5 9.6,7.5 14.4,7.5 19.2,3.5 20,10.5 21,15.5 16.5,20.5 7.5,20.5 3,15.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="7.8" y="11.2" width="2.2" height="2.4" fill="currentColor"/>' +
      '<rect x="14" y="11.2" width="2.2" height="2.4" fill="currentColor"/>' +
      '<polygon points="10.5,14.8 13.5,14.8 12,17" fill="var(--accent)"/>' +
      '<rect x="5.2" y="14.2" width="2.4" height="1.5" fill="var(--accent)" fill-opacity="0.7"/>' +
      '<rect x="16.4" y="14.2" width="2.4" height="1.5" fill="var(--accent)" fill-opacity="0.7"/>',
  },
  {
    code: 'bunny',
    zh: '兔子',
    en: 'Bunny',
    keywords: '兔子 兔兔 萌宠 bunny rabbit',
    group: 'pets',
    anim: 'ear',
    svgInner:
      '<rect x="6.2" y="2.5" width="3.8" height="8" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<g class="emj-a">' +
      '<rect x="14" y="2.5" width="3.8" height="8" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="15.2" y="4.5" width="1.4" height="4.2" fill="var(--accent)"/>' +
      '</g>' +
      '<rect x="4.5" y="10.5" width="15" height="11" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="8.2" y="14" width="2" height="2.4" fill="currentColor"/>' +
      '<rect x="13.8" y="14" width="2" height="2.4" fill="currentColor"/>' +
      '<rect x="10.9" y="16.8" width="2.2" height="2" fill="var(--accent)"/>',
  },
  {
    code: 'bear',
    zh: '小熊',
    en: 'Bear',
    keywords: '熊 小熊 萌宠 bear',
    group: 'pets',
    svgInner:
      '<rect x="3" y="3.5" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="16" y="3.5" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="4.5" y="7" width="15" height="14" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="7.8" y="11" width="2.2" height="2.4" fill="currentColor"/>' +
      '<rect x="14" y="11" width="2.2" height="2.4" fill="currentColor"/>' +
      '<rect x="9" y="14.5" width="6" height="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<rect x="10.8" y="15.6" width="2.4" height="1.8" fill="var(--accent)"/>',
  },
  {
    code: 'fox',
    zh: '狐狸',
    en: 'Fox',
    keywords: '狐狸 机灵 萌宠 fox',
    group: 'pets',
    svgInner:
      '<polygon points="3.5,4 9.5,8.5 14.5,8.5 20.5,4 19.5,14 12,21 4.5,14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<polygon points="5.4,6.4 8,8.5 5.4,10" fill="var(--accent)"/>' +
      '<polygon points="18.6,6.4 16,8.5 18.6,10" fill="var(--accent)"/>' +
      '<rect x="8" y="12" width="2.2" height="2.2" fill="currentColor"/>' +
      '<rect x="13.8" y="12" width="2.2" height="2.2" fill="currentColor"/>' +
      '<rect x="10.8" y="16.4" width="2.4" height="2.2" fill="var(--accent)"/>',
  },
  {
    code: 'panda',
    zh: '熊猫',
    en: 'Panda',
    keywords: '熊猫 国宝 萌宠 panda',
    group: 'pets',
    svgInner:
      '<rect x="3" y="3.5" width="4.8" height="4.8" fill="currentColor"/>' +
      '<rect x="16.2" y="3.5" width="4.8" height="4.8" fill="currentColor"/>' +
      '<rect x="4" y="7" width="16" height="14" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6.5" y="10.5" width="4.2" height="4.2" fill="currentColor"/>' +
      '<rect x="13.3" y="10.5" width="4.2" height="4.2" fill="currentColor"/>' +
      '<rect x="8" y="11.8" width="1.4" height="1.4" fill="var(--accent)"/>' +
      '<rect x="14.6" y="11.8" width="1.4" height="1.4" fill="var(--accent)"/>' +
      '<rect x="10.8" y="16" width="2.4" height="1.8" fill="currentColor"/>',
  },
  {
    code: 'frog',
    zh: '青蛙',
    en: 'Frog',
    keywords: '青蛙 呱呱 萌宠 frog',
    group: 'pets',
    svgInner:
      '<rect x="4.5" y="4" width="5.5" height="5.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="14" y="4" width="5.5" height="5.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6.5" y="6" width="2" height="2" fill="currentColor"/>' +
      '<rect x="15.5" y="6" width="2" height="2" fill="currentColor"/>' +
      '<rect x="3" y="9.5" width="18" height="11" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="5.2" y="13" width="2.4" height="1.8" fill="var(--accent)"/>' +
      '<rect x="16.4" y="13" width="2.4" height="1.8" fill="var(--accent)"/>' +
      '<path d="M8 16.2H16" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'owl',
    zh: '猫头鹰',
    en: 'Owl',
    keywords: '猫头鹰 熬夜 夜猫子 萌宠 owl night',
    group: 'pets',
    svgInner:
      '<path d="M4.5 4.5L8.5 7.5H15.5L19.5 4.5V19.5L15.5 21H8.5L4.5 19.5V4.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="6.8" y="10" width="4.4" height="4.4" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<rect x="12.8" y="10" width="4.4" height="4.4" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<rect x="8.4" y="11.6" width="1.6" height="1.6" fill="currentColor"/>' +
      '<rect x="14" y="11.6" width="1.6" height="1.6" fill="currentColor"/>' +
      '<polygon points="10.6,15.4 13.4,15.4 12,18.2" fill="var(--accent)"/>',
  },
  {
    code: 'duck',
    zh: '鸭鸭',
    en: 'Duck',
    keywords: '鸭子 鸭鸭 冲鸭 萌宠 duck',
    group: 'pets',
    svgInner:
      '<path d="M5 10.5C5 6 8 3.5 12.2 3.5C16.2 3.5 18.8 6 18.8 10V15.5C18.8 18.8 16 20.5 12 20.5C7.8 20.5 5 18.5 5 15.2V10.5Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="8.6" y="8.8" width="2.2" height="2.4" fill="currentColor"/>' +
      '<rect x="13.8" y="8.8" width="2.2" height="2.4" fill="currentColor"/>' +
      '<polygon points="8.5,13.2 16.5,13.2 18,16.5 7,16.5" fill="var(--accent)"/>',
  },
  {
    code: 'penguin',
    zh: '企鹅',
    en: 'Penguin',
    keywords: '企鹅 极地 Linux 萌宠 penguin',
    group: 'pets',
    svgInner:
      '<path d="M6 19.5V8.5L9 3.5H15L18 8.5V19.5H6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.4" y="7.8" width="2" height="2.2" fill="currentColor"/>' +
      '<rect x="13.6" y="7.8" width="2" height="2.2" fill="currentColor"/>' +
      '<polygon points="10.5,10.8 13.5,10.8 12,13.6" fill="var(--accent)"/>' +
      '<rect x="7" y="19.5" width="3.8" height="2" fill="var(--accent)"/>' +
      '<rect x="13.2" y="19.5" width="3.8" height="2" fill="var(--accent)"/>',
  },
  {
    code: 'octopus',
    zh: '章鱼',
    en: 'Octopus',
    keywords: '章鱼 八爪鱼 萌宠 octopus',
    group: 'pets',
    anim: 'spout',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M5 14V8.5C5 4.8 8 2.8 12 2.8C16 2.8 19 4.8 19 8.5V14H5Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="8.4" y="8.5" width="2.2" height="2.4" fill="var(--accent)"/>' +
      '<rect x="13.4" y="8.5" width="2.2" height="2.4" fill="var(--accent)"/>' +
      '<path d="M6 14V20.5M10 14V20.5M14 14V20.5M18 14V20.5" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '</g>',
  },
  {
    code: 'whale',
    zh: '蓝鲸',
    en: 'Whale',
    keywords: '鲸鱼 蓝鲸 大佬 萌宠 whale docker',
    group: 'pets',
    anim: 'spout',
    svgInner:
      '<g class="emj-b">' +
      '<path d="M11 8.5V4M8.5 5.2L11 4L13.5 5.2" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square"/>' +
      '</g>' +
      '<g class="emj-a">' +
      '<path d="M3 16.5V11H16.5L21 8.5V16.5L18.5 19.5H5.5L3 16.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="6.5" y="13.5" width="2.2" height="2.2" fill="currentColor"/>' +
      '</g>',
  },
  {
    code: 'butterfly',
    zh: '蝴蝶',
    en: 'Butterfly',
    keywords: '蝴蝶 翩翩 萌宠 butterfly',
    group: 'pets',
    anim: 'flap',
    svgInner:
      '<polygon class="emj-a" points="11,11.5 3.5,4.5 2.5,12 6,14 4.5,19 11,15" fill="var(--accent)"/>' +
      '<polygon class="emj-b" points="13,11.5 20.5,4.5 21.5,12 18,14 19.5,19 13,15" fill="var(--accent)"/>' +
      '<rect x="11" y="5.5" width="2" height="13.5" fill="currentColor"/>',
  },
  {
    code: 'bee',
    zh: '蜜蜂',
    en: 'Bee',
    keywords: '蜜蜂 勤劳 忙碌 萌宠 bee busy',
    group: 'pets',
    anim: 'flap',
    svgInner:
      '<polygon class="emj-a" points="10.5,9.5 6.5,4 12,6.5" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="miter"/>' +
      '<polygon class="emj-b" points="13.5,9.5 17.5,4 12,6.5" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="miter"/>' +
      '<rect x="4.5" y="10" width="15" height="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="9" y="10" width="2.4" height="9" fill="var(--accent)"/>' +
      '<rect x="13.8" y="10" width="2.4" height="9" fill="currentColor"/>',
  },
  {
    code: 'dino',
    zh: '恐龙',
    en: 'Dino',
    keywords: '恐龙 断网 复古 萌宠 dino trex',
    group: 'pets',
    svgInner:
      '<path d="M10.5 3.5H19.5V10.5H15.5V14.5H12.5V20.5H9.5V16.5H6.5V20.5H4V12.5H7.5V9.5H10.5V3.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="15.5" y="5.5" width="2" height="2" fill="var(--accent)"/>' +
      '<rect x="7" y="6.2" width="2" height="2" fill="var(--accent)"/>',
  },
  {
    code: 'hamster',
    zh: '仓鼠',
    en: 'Hamster',
    keywords: '仓鼠 吃货 可爱 萌宠 hamster',
    group: 'pets',
    svgInner:
      '<rect x="4" y="4" width="4" height="4" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="16" y="4" width="4" height="4" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<path d="M4.5 7.5H19.5L21 14.5L18 20.5H6L3 14.5L4.5 7.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.2" y="11" width="2" height="2.2" fill="currentColor"/>' +
      '<rect x="13.8" y="11" width="2" height="2.2" fill="currentColor"/>' +
      '<rect x="5.2" y="14.2" width="3" height="2.4" fill="var(--accent)"/>' +
      '<rect x="15.8" y="14.2" width="3" height="2.4" fill="var(--accent)"/>',
  },
  {
    code: 'koala',
    zh: '考拉',
    en: 'Koala',
    keywords: '考拉 树袋熊 悠闲 萌宠 koala',
    group: 'pets',
    svgInner:
      '<rect x="2" y="5.5" width="5" height="7" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="17" y="5.5" width="5" height="7" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="6.5" y="5.5" width="11" height="14.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="8.2" y="10.2" width="1.8" height="2.2" fill="currentColor"/>' +
      '<rect x="14" y="10.2" width="1.8" height="2.2" fill="currentColor"/>' +
      '<rect x="10.6" y="11.8" width="2.8" height="5" fill="var(--accent)"/>',
  },
  {
    code: 'chick',
    zh: '小鸡',
    en: 'Chick',
    keywords: '小鸡 破壳 萌新 萌宠 chick',
    group: 'pets',
    svgInner:
      '<path d="M6 12.5V6.5L9 4H15L18 6.5V12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.6" y="7.8" width="2" height="2" fill="currentColor"/>' +
      '<rect x="13.4" y="7.8" width="2" height="2" fill="currentColor"/>' +
      '<polygon points="10.8,10 13.2,10 12,12.2" fill="var(--accent)"/>' +
      '<polygon points="4.5,13 8,15.5 12,12.8 16,15.5 19.5,13 18.5,20.5 5.5,20.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>',
  },
  {
    code: 'shark',
    zh: '鲨鱼',
    en: 'Shark',
    keywords: '鲨鱼 凶猛 酷 萌宠 shark',
    group: 'pets',
    svgInner:
      '<path d="M3 16.5L8.5 10.5L11.5 3.5L14.5 10.5L21 13.5V18.5H3V16.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="15.5" y="12.5" width="2.2" height="2.2" fill="var(--accent)"/>' +
      '<path d="M11 18.5V16M14 18.5V16M17 18.5V16" stroke="var(--accent)" stroke-width="1.6"/>',
  },
  {
    code: 'deer',
    zh: '小鹿',
    en: 'Deer',
    keywords: '小鹿 麋鹿 林间 萌宠 deer',
    group: 'pets',
    svgInner:
      '<path d="M7.5 9V3M7.5 5.5L5 3.5M16.5 9V3M16.5 5.5L19 3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>' +
      '<polygon points="6,9 18,9 16,20.5 8,20.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="8.5" y="12.2" width="2" height="2.2" fill="currentColor"/>' +
      '<rect x="13.5" y="12.2" width="2" height="2.2" fill="currentColor"/>' +
      '<rect x="10.6" y="16" width="2.8" height="2.6" fill="var(--accent)"/>',
  },
  {
    code: 'dragon',
    zh: '瑞龙',
    en: 'Dragon',
    keywords: '龙 瑞龙 霸气 神兽 萌宠 dragon',
    group: 'pets',
    svgInner:
      '<path d="M5 4L8 8.5H16L19 4M4.5 11.5L7.5 8.5H16.5L19.5 11.5V17.5L15 20.5H9L4.5 17.5V11.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<polygon points="7.5,12 10.5,13.5 7.5,15" fill="var(--accent)"/>' +
      '<polygon points="16.5,12 13.5,13.5 16.5,15" fill="var(--accent)"/>' +
      '<path d="M9.5 17.5H14.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. GEEK · 极客 (20 — developer & craft tools, 7 animated)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'terminal',
    zh: '终端',
    en: 'Terminal',
    keywords: '终端 命令行 代码 极客 terminal cli shell',
    group: 'geek',
    anim: 'cursor',
    svgInner:
      '<rect x="2" y="3.5" width="20" height="17" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M6 9.2L9.8 12L6 14.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>' +
      '<rect class="emj-a" x="12" y="13.6" width="5.5" height="2.2" fill="var(--accent)"/>',
  },
  {
    code: 'bug',
    zh: '捉虫',
    en: 'Bug',
    keywords: 'bug 捉虫 调试 报错 极客 bug debug',
    group: 'geek',
    anim: 'crawl',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M9 5.5L7 3M15 5.5L17 3M3 10.5H6.5M17.5 10.5H21M3 15.5H6.5M17.5 15.5H21" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="6.5" y="6.5" width="11" height="13.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<line x1="12" y1="10" x2="12" y2="20" stroke="var(--accent)" stroke-width="2"/>' +
      '<line x1="6.5" y1="10" x2="17.5" y2="10" stroke="currentColor" stroke-width="1.8"/>' +
      '</g>',
  },
  {
    code: 'git',
    zh: '分支',
    en: 'Git Branch',
    keywords: 'git 分支 合并 提交 极客 git branch merge',
    group: 'geek',
    svgInner:
      '<line x1="7" y1="6.5" x2="7" y2="17.5" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M17 8.5V11.5L7 15.5" fill="none" stroke="var(--accent)" stroke-width="2"/>' +
      '<rect x="4.5" y="3" width="5" height="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="16" width="5" height="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="14.5" y="3.5" width="5" height="5" fill="var(--accent)"/>',
  },
  {
    code: 'cpu',
    zh: '芯片',
    en: 'CPU',
    keywords: '芯片 处理器 硬件 极客 cpu chip hardware',
    group: 'geek',
    svgInner:
      '<rect x="6" y="6" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="9.5" y="9.5" width="5" height="5" fill="var(--accent)"/>' +
      '<path d="M9 2.5V6M15 2.5V6M9 18V21.5M15 18V21.5M2.5 9H6M2.5 15H6M18 9H21.5M18 15H21.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>',
  },
  {
    code: 'server',
    zh: '服务器',
    en: 'Server',
    keywords: '服务器 机房 运维 极客 server ops host',
    group: 'geek',
    anim: 'led',
    svgInner:
      '<rect x="3" y="3.5" width="18" height="7" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="3" y="13.5" width="18" height="7" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect class="emj-a" x="6" y="6" width="2.4" height="2" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="6" y="16" width="2.4" height="2" fill="var(--accent)"/>' +
      '<line x1="11" y1="7" x2="18" y2="7" stroke="currentColor" stroke-width="1.8"/>' +
      '<line x1="11" y1="17" x2="18" y2="17" stroke="currentColor" stroke-width="1.8"/>',
  },
  {
    code: 'keyboard',
    zh: '键盘',
    en: 'Keyboard',
    keywords: '键盘 机械键盘 打字 极客 keyboard type',
    group: 'geek',
    svgInner:
      '<rect x="2" y="5.5" width="20" height="13" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="5" y="8.5" width="2.5" height="2.2" fill="currentColor"/>' +
      '<rect x="9" y="8.5" width="2.5" height="2.2" fill="currentColor"/>' +
      '<rect x="13" y="8.5" width="2.5" height="2.2" fill="currentColor"/>' +
      '<rect x="17" y="8.5" width="2.2" height="5.8" fill="var(--accent)"/>' +
      '<rect x="6.5" y="13" width="8.5" height="2.2" fill="currentColor"/>',
  },
  {
    code: 'shield',
    zh: '防护盾',
    en: 'Shield',
    keywords: '安全 盾牌 防护 极客 shield security safe',
    group: 'geek',
    svgInner:
      '<polygon points="12,2.5 20,5.5 20,13.5 12,21.5 4,13.5 4,5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<path d="M12 7.5V15.5M8 11.5H16" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="square"/>',
  },
  {
    code: 'lock',
    zh: '加密锁',
    en: 'Lock',
    keywords: '锁 加密 隐私 安全 极客 lock crypto',
    group: 'geek',
    svgInner:
      '<path d="M8 10V6.5C8 4.2 9.8 2.8 12 2.8C14.2 2.8 16 4.2 16 6.5V10" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="10" width="15" height="11" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="10.6" y="13.5" width="2.8" height="4.2" fill="var(--accent)"/>',
  },
  {
    code: 'key',
    zh: '密钥',
    en: 'Key',
    keywords: '钥匙 密钥 密码 通行证 极客 key token pass',
    group: 'geek',
    svgInner:
      '<rect x="3" y="7.5" width="8.5" height="8.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6" y="10.5" width="2.5" height="2.5" fill="var(--accent)"/>' +
      '<path d="M11.5 11.8H21V15.5M17 11.8V14.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'wrench',
    zh: '扳手',
    en: 'Wrench',
    keywords: '扳手 修理 工具 维护 极客 wrench fix tool',
    group: 'geek',
    svgInner:
      '<path d="M14.5 3.5L11.5 6.5V10L4 17.5L6.5 20L14 12.5H17.5L20.5 9.5L17.8 6.8L15.8 8.8L15.2 8.2L17.2 6.2L14.5 3.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<rect x="5.5" y="16.5" width="2.4" height="2.4" fill="var(--accent)"/>',
  },
  {
    code: 'database',
    zh: '数据库',
    en: 'Database',
    keywords: '数据库 存储 sql 极客 database db data',
    group: 'geek',
    svgInner:
      '<rect x="4.5" y="3.5" width="15" height="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="9.5" width="15" height="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="15.5" width="15" height="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="14.5" y="5.2" width="2.4" height="1.6" fill="var(--accent)"/>' +
      '<rect x="14.5" y="11.2" width="2.4" height="1.6" fill="var(--accent)"/>' +
      '<rect x="14.5" y="17.2" width="2.4" height="1.6" fill="var(--accent)"/>',
  },
  {
    code: 'cloud',
    zh: '云端',
    en: 'Cloud',
    keywords: '云端 同步 上传 极客 cloud sync',
    group: 'geek',
    svgInner:
      '<path d="M6.5 18.5H18.5L21 15.8V12.5L18 10H16.5L14 6H9L6.5 9.5H5L3 12V16L6.5 18.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<path d="M12 16V10.5M9.5 13L12 10.5L14.5 13" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>',
  },
  {
    code: 'wifi',
    zh: '信号',
    en: 'Signal',
    keywords: '信号 网络 满格 极客 wifi signal net',
    group: 'geek',
    anim: 'signal',
    svgInner:
      '<rect class="emj-a" x="10.4" y="17.2" width="3.2" height="3.2" fill="var(--accent)"/>' +
      '<path class="emj-b" d="M7.5 14.2C9.8 11.8 14.2 11.8 16.5 14.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/>' +
      '<path class="emj-c" d="M3.8 10.4C8.2 6.2 15.8 6.2 20.2 10.4" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'battery',
    zh: '满电',
    en: 'Charged',
    keywords: '满电 充电 能量 极客 battery power full',
    group: 'geek',
    anim: 'signal',
    svgInner:
      '<rect x="2.5" y="6.5" width="16.5" height="11" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="19" y="9.8" width="2.5" height="4.4" fill="currentColor"/>' +
      '<rect class="emj-a" x="5.2" y="9.2" width="2.8" height="5.6" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="9.4" y="9.2" width="2.8" height="5.6" fill="var(--accent)"/>' +
      '<rect class="emj-c" x="13.6" y="9.2" width="2.8" height="5.6" fill="var(--accent)"/>',
  },
  {
    code: 'bot',
    zh: '机器人',
    en: 'Bot',
    keywords: '机器人 AI 自动 极客 bot ai robot',
    group: 'geek',
    anim: 'led',
    svgInner:
      '<line x1="12" y1="4.5" x2="12" y2="7.5" stroke="currentColor" stroke-width="2"/>' +
      '<rect class="emj-a" x="10.5" y="2.2" width="3" height="2.6" fill="var(--accent)"/>' +
      '<rect x="4" y="7.5" width="16" height="13" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect class="emj-b" x="7.5" y="11.5" width="2.8" height="2.8" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="13.7" y="11.5" width="2.8" height="2.8" fill="var(--accent)"/>' +
      '<line x1="8.5" y1="17.2" x2="15.5" y2="17.2" stroke="currentColor" stroke-width="1.8"/>',
  },
  {
    code: 'magnet',
    zh: '磁铁',
    en: 'Magnet',
    keywords: '磁铁 吸引 极客 magnet attract',
    group: 'geek',
    svgInner:
      '<path d="M5 4V13C5 17 8 20 12 20C16 20 19 17 19 13V4H15V13C15 14.8 13.7 16 12 16C10.3 16 9 14.8 9 13V4H5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="5" y="4" width="4" height="4" fill="var(--accent)"/>' +
      '<rect x="15" y="4" width="4" height="4" fill="var(--accent)"/>',
  },
  {
    code: 'compass',
    zh: '指南针',
    en: 'Compass',
    keywords: '指南针 方向 探索 极客 compass explore',
    group: 'geek',
    anim: 'compass',
    svgInner:
      '<rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<g class="emj-a">' +
      '<polygon points="12,6 14.6,12 12,18 9.4,12" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<polygon points="12,6 14.6,12 9.4,12" fill="var(--accent)"/>' +
      '</g>',
  },
  {
    code: 'globe',
    zh: '全球',
    en: 'Globe',
    keywords: '地球 全球 互联 极客 globe web world',
    group: 'geek',
    svgInner:
      '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<ellipse cx="12" cy="12" rx="4.2" ry="9" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="1.6"/>' +
      '<rect x="14.5" y="7" width="2.8" height="2.8" fill="var(--accent)"/>',
  },
  {
    code: 'flask',
    zh: '实验',
    en: 'Lab',
    keywords: '实验 烧瓶 科研 测试 极客 flask lab test',
    group: 'geek',
    anim: 'bubble',
    svgInner:
      '<path d="M9 3H15M10 3V9.5L4.5 19.5V20.8H19.5V19.5L14 9.5V3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<polygon points="6.6,16.5 17.4,16.5 18.8,19.6 5.2,19.6" fill="var(--accent)"/>' +
      '<rect class="emj-a" x="10.4" y="12.2" width="2.2" height="2.2" fill="var(--accent)"/>' +
      '<rect class="emj-b" x="12.6" y="8.8" width="1.8" height="1.8" fill="var(--accent)"/>',
  },
  {
    code: 'chip',
    zh: '算力',
    en: 'Circuit',
    keywords: '电路 算力 架构 极客 circuit chip tech',
    group: 'geek',
    svgInner:
      '<rect x="8" y="8" width="8" height="8" fill="var(--accent)"/>' +
      '<path d="M3 6H8V8M21 6H16V8M3 18H8V16M21 18H16V16M12 2.5V8M12 16V21.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="10.5" y="10.5" width="3" height="3" fill="currentColor"/>',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. LIFE · 生活 (20 — food, weather, Shanshi & hobbies, 6 animated)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    code: 'tea',
    zh: '清茶',
    en: 'Tea',
    keywords: '茶 喝茶 惬意 生活 tea',
    group: 'life',
    anim: 'steam',
    svgInner:
      '<path class="emj-a" d="M8.5 7V3.5" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square"/>' +
      '<path class="emj-b" d="M13 7V2.8" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square"/>' +
      '<path d="M4 9.5H17.5V16.5C17.5 19 15.5 20.5 12 20.5H9.5C6 20.5 4 19 4 16.5V9.5Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M17.5 11.2H20.5V15.8H17.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="7" y="13" width="7.5" height="2" fill="var(--accent)" fill-opacity="0.7"/>',
  },
  {
    code: 'boba',
    zh: '奶茶',
    en: 'Boba Tea',
    keywords: '奶茶 珍珠 快乐水 生活 boba milktea',
    group: 'life',
    svgInner:
      '<line x1="14.5" y1="2.5" x2="12" y2="8.5" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="square"/>' +
      '<polygon points="6.5,8.5 17.5,8.5 16,21 8,21" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<line x1="5" y1="8.5" x2="19" y2="8.5" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="9.2" y="16.5" width="2.2" height="2.2" fill="var(--accent)"/>' +
      '<rect x="12.6" y="16.5" width="2.2" height="2.2" fill="currentColor"/>' +
      '<rect x="11" y="13.5" width="2.2" height="2.2" fill="var(--accent)"/>',
  },
  {
    code: 'ramen',
    zh: '拉面',
    en: 'Ramen',
    keywords: '拉面 干饭 宵夜 美食 生活 ramen noodle food',
    group: 'life',
    svgInner:
      '<path d="M4 5.5L20 3.5M4 8.5L20 7.2" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="square"/>' +
      '<path d="M3.5 11.5H20.5V14.5C20.5 18 17.2 20.2 12 20.2C6.8 20.2 3.5 18 3.5 14.5V11.5Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<line x1="8" y1="21.2" x2="16" y2="21.2" stroke="currentColor" stroke-width="2"/>',
  },
  {
    code: 'cake',
    zh: '蛋糕',
    en: 'Cake',
    keywords: '蛋糕 生日 甜品 庆祝 生活 cake birthday',
    group: 'life',
    anim: 'blaze',
    svgInner:
      '<polygon class="emj-a" points="12,2.5 14,5.8 12,7.2 10,5.8" fill="var(--accent)"/>' +
      '<line x1="12" y1="7.5" x2="12" y2="10.5" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4" y="10.5" width="16" height="10" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M4 15H20" stroke="var(--accent)" stroke-width="2"/>',
  },
  {
    code: 'beer',
    zh: '干杯',
    en: 'Cheers',
    keywords: '干杯 啤酒 聚会 放松 生活 beer cheers drink',
    group: 'life',
    svgInner:
      '<rect x="4.5" y="7.5" width="11.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M16 10H19.8V16.8H16" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.5" y="4" width="11.5" height="3.8" fill="var(--accent)"/>' +
      '<line x1="8.2" y1="11" x2="8.2" y2="17.5" stroke="currentColor" stroke-width="1.6"/>' +
      '<line x1="12.2" y1="11" x2="12.2" y2="17.5" stroke="currentColor" stroke-width="1.6"/>',
  },
  {
    code: 'pizza',
    zh: '披萨',
    en: 'Pizza',
    keywords: '披萨 美食 派对 生活 pizza food',
    group: 'life',
    svgInner:
      '<polygon points="4,4.5 20.5,10 9.5,20.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<line x1="5.8" y1="8.2" x2="16.5" y2="11.8" stroke="currentColor" stroke-width="1.6"/>' +
      '<rect x="9.5" y="11" width="2.4" height="2.4" fill="var(--accent)"/>' +
      '<rect x="13" y="13.8" width="2.2" height="2.2" fill="var(--accent)"/>',
  },
  {
    code: 'sun',
    zh: '晴朗',
    en: 'Sunny',
    keywords: '太阳 晴天 早安 好天气 生活 sun sunny',
    group: 'life',
    anim: 'spin',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M12 2V5M12 19V22M2 12H5M19 12H22M4.8 4.8L7 7M17 17L19.2 19.2M19.2 4.8L17 7M7 17L4.8 19.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"/>' +
      '</g>' +
      '<rect class="emj-b" x="8.2" y="8.2" width="7.6" height="7.6" fill="var(--accent)"/>',
  },
  {
    code: 'moon',
    zh: '弯月',
    en: 'Moon',
    keywords: '月亮 晚安 夜晚 生活 moon night',
    group: 'life',
    anim: 'twinkle',
    svgInner:
      '<path d="M15.8 17.8C11.2 17.8 8 14.4 8 9.8C8 7.5 9 5.5 10.6 4.2C6.4 4.8 3.5 8.4 3.5 12.6C3.5 17.4 7.4 21 12.2 21C15.5 21 18.4 19.2 19.8 16.5C18.6 17.3 17.3 17.8 15.8 17.8Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<polygon class="emj-a" points="17.5,4 18.6,6.6 21.2,7.7 18.6,8.8 17.5,11.4 16.4,8.8 13.8,7.7 16.4,6.6" fill="var(--accent)"/>',
  },
  {
    code: 'rain',
    zh: '下雨',
    en: 'Rain',
    keywords: '下雨 阴天 雨滴 生活 rain weather',
    group: 'life',
    anim: 'rain',
    svgInner:
      '<path d="M6 14H18.5L21 11.5V8.5L18 6.5H16L13.5 3.5H8.5L6.5 6.5H5L3 9V11.8L6 14Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>' +
      '<line class="emj-a" x1="8" y1="16.2" x2="6.8" y2="20.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<line class="emj-b" x1="12.5" y1="16.2" x2="11.3" y2="20.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>' +
      '<line class="emj-c" x1="17" y1="16.2" x2="15.8" y2="20.5" stroke="var(--accent)" stroke-width="2" stroke-linecap="square"/>',
  },
  {
    code: 'snow',
    zh: '飘雪',
    en: 'Snow',
    keywords: '下雪 冬天 雪花 生活 snow winter',
    group: 'life',
    anim: 'spin',
    svgInner:
      '<g class="emj-a">' +
      '<path d="M12 2.5V21.5M3.8 7.2L20.2 16.8M20.2 7.2L3.8 16.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="10.2" y="10.2" width="3.6" height="3.6" fill="var(--accent)"/>' +
      '</g>',
  },
  {
    code: 'mountain',
    zh: '山色',
    en: 'Mountain',
    keywords: '山 山色 风景 旅行 生活 mountain shanse',
    group: 'life',
    svgInner:
      '<polygon points="2.5,20 9.5,6.5 14.5,14.5 17,10.5 21.5,20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="16" y="4" width="3.8" height="3.8" fill="var(--accent)"/>',
  },
  {
    code: 'gem',
    zh: '山石',
    en: 'Shanshi Gem',
    keywords: '山石 宝石 晶石 财富 生活 gem stone diamond shanshi',
    group: 'life',
    anim: 'twinkle',
    svgInner:
      '<polygon points="6.5,4 17.5,4 21.5,9.5 12,21 2.5,9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<line x1="2.5" y1="9.5" x2="21.5" y2="9.5" stroke="currentColor" stroke-width="1.6"/>' +
      '<polygon class="emj-a" points="12,9.5 15.2,9.5 12,18.2 8.8,9.5" fill="var(--accent)"/>',
  },
  {
    code: 'dice',
    zh: '骰子',
    en: 'Dice',
    keywords: '骰子 运气 游戏 游艺 生活 dice game luck',
    group: 'life',
    svgInner:
      '<rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="6.5" y="6.5" width="2.6" height="2.6" fill="currentColor"/>' +
      '<rect x="14.9" y="6.5" width="2.6" height="2.6" fill="currentColor"/>' +
      '<rect x="10.7" y="10.7" width="2.6" height="2.6" fill="var(--accent)"/>' +
      '<rect x="6.5" y="14.9" width="2.6" height="2.6" fill="currentColor"/>' +
      '<rect x="14.9" y="14.9" width="2.6" height="2.6" fill="currentColor"/>',
  },
  {
    code: 'cards',
    zh: '扑克',
    en: 'Cards',
    keywords: '扑克 纸牌 二十一点 游艺 生活 cards poker',
    group: 'life',
    svgInner:
      '<rect x="4" y="3" width="12.5" height="17" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M16.5 6H20V21H8.5V20" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<polygon points="10.2,8.5 13,11.5 10.2,14.5 7.4,11.5" fill="var(--accent)"/>',
  },
  {
    code: 'gamepad',
    zh: '手柄',
    en: 'Gamepad',
    keywords: '手柄 游戏 开黑 游艺 生活 gamepad play',
    group: 'life',
    svgInner:
      '<path d="M3 9.5H21L21.5 18.5H16.8L14.8 15.5H9.2L7.2 18.5H2.5L3 9.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<path d="M7.5 11.2V14.8M5.7 13H9.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"/>' +
      '<rect x="14.8" y="11.5" width="2" height="2" fill="var(--accent)"/>' +
      '<rect x="17.2" y="13.2" width="2" height="2" fill="var(--accent)"/>',
  },
  {
    code: 'camera',
    zh: '相机',
    en: 'Camera',
    keywords: '相机 摄影 拍照 打卡 生活 camera photo',
    group: 'life',
    svgInner:
      '<path d="M3 7.5H7.5L9.2 4.8H14.8L16.5 7.5H21V19.5H3V7.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="9" y="10.5" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1.9"/>' +
      '<rect x="17" y="9.8" width="2" height="2" fill="var(--accent)"/>',
  },
  {
    code: 'book',
    zh: '阅读',
    en: 'Reading',
    keywords: '读书 阅读 笔记 学习 生活 book read',
    group: 'life',
    svgInner:
      '<path d="M3 5H11V19.5H3V5ZM13 5H21V19.5H13V5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<polygon points="15.5,5 18.5,5 18.5,12.5 17,10.8 15.5,12.5" fill="var(--accent)"/>',
  },
  {
    code: 'music',
    zh: '音乐',
    en: 'Music',
    keywords: '音乐 听歌 旋律 生活 music note song',
    group: 'life',
    svgInner:
      '<path d="M9.5 17V5.5L19.5 3.5V15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>' +
      '<rect x="5" y="15.5" width="4.8" height="4" fill="var(--accent)"/>' +
      '<rect x="15" y="13.5" width="4.8" height="4" fill="var(--accent)"/>',
  },
  {
    code: 'flower',
    zh: '小花',
    en: 'Flower',
    keywords: '花朵 小红花 表扬 礼物 生活 flower bloom',
    group: 'life',
    svgInner:
      '<rect x="9.5" y="2.8" width="5" height="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="9.5" y="15.7" width="5" height="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="2.8" y="9.5" width="5.5" height="5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="15.7" y="9.5" width="5.5" height="5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="9.4" y="9.4" width="5.2" height="5.2" fill="var(--accent)"/>',
  },
  {
    code: 'gift',
    zh: '礼物',
    en: 'Gift',
    keywords: '礼物 惊喜 福利 赠送 生活 gift present box',
    group: 'life',
    svgInner:
      '<rect x="3" y="8" width="18" height="4.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="4.8" y="12.2" width="14.4" height="8.8" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<rect x="10.8" y="8" width="2.4" height="13" fill="var(--accent)"/>' +
      '<path d="M12 8L7.5 4H10.5L12 8ZM12 8L16.5 4H13.5L12 8Z" fill="var(--accent)"/>',
  },
]

const CURATED_FACES_CODES: readonly string[] = [
  'smile', 'happy', 'wink', 'cool', 'think',
  'love', 'wow', 'sweat', 'shy', 'salute',
  'cat', 'ghost', 'rofl', 'cry', 'angry',
  'stare', 'nod', 'shake', 'drip', 'zzz',
]

const CURATED_STAMPS_CODES: readonly string[] = [
  'like', 'clap', 'heart', 'fire', 'spark',
  'idea', 'coffee', 'rocket', 'party', 'code',
  'eyes', 'bolt', 'heartbeat', 'wave', 'spinstar',
  'blaze', 'typing', 'confetti', 'terminal', 'gem',
]

const RAW_VECTOR_BY_CODE = new Map<string, RawSwissVectorDef>(RAW_SWISS_VECTOR_LIST.map(v => [v.code, v]))
const CURATED_FACE_SET = new Set(CURATED_FACES_CODES)
const CURATED_STAMP_SET = new Set(CURATED_STAMPS_CODES)

const CURATED_VECTORS: SwissEmojiDef[] = [
  ...CURATED_FACES_CODES.map(code => {
    const raw = RAW_VECTOR_BY_CODE.get(code)!
    return { ...raw, group: 'faces' as const }
  }),
  ...CURATED_STAMPS_CODES.map(code => {
    const raw = RAW_VECTOR_BY_CODE.get(code)!
    return { ...raw, group: 'stamps' as const }
  }),
]

const LEGACY_HIDDEN_VECTORS: SwissEmojiDef[] = RAW_SWISS_VECTOR_LIST
  .filter(raw => !CURATED_FACE_SET.has(raw.code) && !CURATED_STAMP_SET.has(raw.code))
  .map(raw => ({
    ...raw,
    group: raw.group === 'faces' ? 'faces' : 'stamps',
    pickerHidden: true,
  }))

const TG_STICKER_DEFS: SwissEmojiDef[] = TG_STICKER_LIST.map(s => ({
  code: s.code,
  zh: s.zh,
  en: s.en,
  keywords: s.keywords,
  group: s.group,
  anim: 'webp',
  src: s.src,
}))

/** Complete registry of all 320 shortcodes (40 curated Swiss vectors + 200 animated stickers + 80 legacy vectors) */
export const SWISS_EMOJI_LIST: readonly SwissEmojiDef[] = [
  ...CURATED_VECTORS,
  ...TG_STICKER_DEFS,
  ...LEGACY_HIDDEN_VECTORS,
]

/** Curated 240 stickers shown across the 7 tabs in EmojiPicker (2 own vector tabs + 5 viral animated packs × 40) */
export const SWISS_PICKER_LIST: readonly SwissEmojiDef[] = [
  ...CURATED_VECTORS,
  ...TG_STICKER_DEFS,
]

export const SWISS_EMOJI_MAP = new Map<string, SwissEmojiDef>(SWISS_EMOJI_LIST.map(e => [e.code, e]))

export function isImageSticker(item: SwissEmojiDef): boolean {
  return Boolean(item.src)
}

export function getSwissEmojiSvgClass(item: SwissEmojiDef): string {
  return item.anim && item.anim !== 'webp' ? `sw-emj-svg is-anim sw-emj-anim-${item.anim}` : 'sw-emj-svg'
}

export function SwissEmojiGraphic({ item, size = 22 }: { item: SwissEmojiDef; size?: number }) {
  if (item.src) {
    return (
      <img
        src={item.src}
        width={size}
        height={size}
        className="sw-emj-img"
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
      />
    )
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={getSwissEmojiSvgClass(item)}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: item.svgInner || '' }}
    />
  )
}

function escapeAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Shared HTML serializer for Markdown / comments / DOM hydration */
export function renderSwissEmojiHtml(def: SwissEmojiDef, size = 18, language: Language = 'zh'): string {
  const tip = escapeAttr(getSwissEmojiLabel(def.code, language))
  if (def.src) {
    const stickerSize = Math.max(40, size)
    return `<span class="sw-emj sw-emj-sticker is-animated" role="img" aria-label="${tip}"><img class="sw-emj-img" src="${escapeAttr(def.src)}" width="${stickerSize}" height="${stickerSize}" alt="${tip}" loading="lazy" decoding="async" draggable="false" /></span>`
  }
  const wrapClass = def.anim ? 'sw-emj is-animated' : 'sw-emj'
  const svgClass = getSwissEmojiSvgClass(def)
  return `<span class="${wrapClass}" role="img" aria-label="${tip}"><svg width="${size}" height="${size}" viewBox="0 0 24 24" class="${svgClass}" aria-hidden="true">${def.svgInner || ''}</svg></span>`
}

/**
 * Safely renders plain guestbook text with inline Swiss vector emojis & animated stickers (`:smile:`, `:capoo_01:`, etc.).
 * Unknown `:tokens:` are kept untouched as plain text. Zero HTML injection.
 */
export function renderTextWithSwissEmojis(text: string, language: Language = 'zh'): ReactNode[] {
  const parts = String(text || '').split(SWISS_EMOJI_SPLIT_RE)
  return parts.map((part, idx) => {
    if (part.length >= 4 && part.startsWith(':') && part.endsWith(':')) {
      const code = part.slice(1, -1)
      const def = SWISS_EMOJI_MAP.get(code)
      if (def) {
        const label = getSwissEmojiLabel(def.code, language)
        const sticker = isImageSticker(def)
        return (
          <span
            key={`${idx}-${code}`}
            className={sticker ? 'sw-emj sw-emj-sticker is-animated' : def.anim ? 'sw-emj is-animated' : 'sw-emj'}
            role="img"
            aria-label={label}
          >
            <SwissEmojiGraphic item={def} size={sticker ? 40 : 18} />
          </span>
        )
      }
    }
    return part
  })
}

/**
 * Hydrates `:code:` shortcodes inside already-sanitized Markdown HTML (skipping tags, <code>, and <pre>).
 */
export function hydrateSwissEmojisInHtml(html: string, language: Language = 'zh'): string {
  if (!html || !html.includes(':')) return html
  const segments = html.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/gi)
  return segments
    .map(seg => {
      if (!seg || seg.startsWith('<')) return seg
      return seg.replace(SWISS_EMOJI_TOKEN_RE, (full, code: string) => {
        const def = SWISS_EMOJI_MAP.get(code)
        if (!def) return full
        return renderSwissEmojiHtml(def, 18, language)
      })
    })
    .join('')
}
