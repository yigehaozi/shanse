import type { Language } from './languages'

export const DEFAULT_LEVEL_TITLES_I18N: Record<number, Record<Language, string>> = {
  1: { zh: '初石', 'zh-TW': '初石', en: 'Pebble', ja: '初石', ko: '초석', ru: 'Галька', fr: 'Galet', de: 'Kiesel', es: 'Guijarro', pt: 'Seixo' },
  2: { zh: '青岚', 'zh-TW': '青嵐', en: 'Mist', ja: '青嵐', ko: '청람', ru: 'Дымка', fr: 'Brume', de: 'Nebel', es: 'Bruma', pt: 'Névoa' },
  3: { zh: '松声', 'zh-TW': '松聲', en: 'Pine', ja: '松声', ko: '송성', ru: 'Сосна', fr: 'Pin', de: 'Kiefer', es: 'Pino', pt: 'Pinho' },
  4: { zh: '云岫', 'zh-TW': '雲岫', en: 'Ridge', ja: '雲岫', ko: '운수', ru: 'Хребет', fr: 'Crête', de: 'Grat', es: 'Cresta', pt: 'Crista' },
  5: { zh: '叠峰', 'zh-TW': '疊峰', en: 'Summit', ja: '畳峰', ko: '첩봉', ru: 'Вершина', fr: 'Sommet', de: 'Gipfel', es: 'Cumbre', pt: 'Cume' },
  6: { zh: '观澜', 'zh-TW': '觀瀾', en: 'Tide', ja: '観瀾', ko: '관란', ru: 'Прилив', fr: 'Marée', de: 'Gezeit', es: 'Marea', pt: 'Maré' },
  7: { zh: '听泉', 'zh-TW': '聽泉', en: 'Spring', ja: '聴泉', ko: '청천', ru: 'Родник', fr: 'Source', de: 'Quelle', es: 'Manantial', pt: 'Nascente' },
  8: { zh: '翠微', 'zh-TW': '翠微', en: 'Glade', ja: '翠微', ko: '취미', ru: 'Просека', fr: 'Clairière', de: 'Lichtung', es: 'Claro', pt: 'Clareira' },
  9: { zh: '竹影', 'zh-TW': '竹影', en: 'Bamboo', ja: '竹影', ko: '죽영', ru: 'Бамбук', fr: 'Bambou', de: 'Bambus', es: 'Bambú', pt: 'Bambu' },
  10: { zh: '溪月', 'zh-TW': '溪月', en: 'Brook', ja: '渓月', ko: '계월', ru: 'Ручей', fr: 'Ruisseau', de: 'Bach', es: 'Arroyo', pt: 'Riacho' },
  11: { zh: '烟霞', 'zh-TW': '煙霞', en: 'Haze', ja: '煙霞', ko: '연하', ru: 'Марево', fr: 'Halo', de: 'Dunst', es: 'Calima', pt: 'Brisa' },
  12: { zh: '飞瀑', 'zh-TW': '飛瀑', en: 'Cascade', ja: '飛瀑', ko: '비폭', ru: 'Каскад', fr: 'Cascade', de: 'Kaskade', es: 'Cascada', pt: 'Cascata' },
  13: { zh: '苍崖', 'zh-TW': '蒼崖', en: 'Cliff', ja: '蒼崖', ko: '창애', ru: 'Утёс', fr: 'Falaise', de: 'Klippe', es: 'Acantilado', pt: 'Penhasco' },
  14: { zh: '霜林', 'zh-TW': '霜林', en: 'Frost', ja: '霜林', ko: '상림', ru: 'Иней', fr: 'Givre', de: 'Reif', es: 'Escarcha', pt: 'Geada' },
  15: { zh: '晴雪', 'zh-TW': '晴雪', en: 'Snow', ja: '晴雪', ko: '청설', ru: 'Снег', fr: 'Neige', de: 'Schnee', es: 'Nieve', pt: 'Neve' },
  16: { zh: '浮云', 'zh-TW': '浮雲', en: 'Cloud', ja: '浮雲', ko: '부운', ru: 'Облако', fr: 'Nuage', de: 'Wolke', es: 'Nube', pt: 'Nuvem' },
  17: { zh: '鹤影', 'zh-TW': '鶴影', en: 'Crane', ja: '鶴影', ko: '학영', ru: 'Журавль', fr: 'Grue', de: 'Kranich', es: 'Grulla', pt: 'Grou' },
  18: { zh: '丹枫', 'zh-TW': '丹楓', en: 'Maple', ja: '丹楓', ko: '단풍', ru: 'Клён', fr: 'Érable', de: 'Ahorn', es: 'Arce', pt: 'Bordo' },
  19: { zh: '霁虹', 'zh-TW': '霽虹', en: 'Prism', ja: '霽虹', ko: '제홍', ru: 'Призма', fr: 'Prisme', de: 'Prisma', es: 'Prisma', pt: 'Prisma' },
  20: { zh: '绝顶', 'zh-TW': '絕頂', en: 'Apex', ja: '絶頂', ko: '절정', ru: 'Апекс', fr: 'Apogée', de: 'Zenit', es: 'Cúspide', pt: 'Ápice' },
  21: { zh: '沧溟', 'zh-TW': '滄溟', en: 'Abyss', ja: '滄溟', ko: '창명', ru: 'Бездна', fr: 'Abysse', de: 'Abgrund', es: 'Abismo', pt: 'Abismo' },
  22: { zh: '揽月', 'zh-TW': '攬月', en: 'Lunar', ja: '攬月', ko: '남월', ru: 'Луна', fr: 'Lunaire', de: 'Lunar', es: 'Lunar', pt: 'Lunar' },
  23: { zh: '星河', 'zh-TW': '星河', en: 'Astral', ja: '星河', ko: '성하', ru: 'Астрал', fr: 'Astral', de: 'Astral', es: 'Astral', pt: 'Astral' },
  24: { zh: '玄穹', 'zh-TW': '玄穹', en: 'Zenith', ja: '玄穹', ko: '현궁', ru: 'Зенит', fr: 'Zénith', de: 'Firmament', es: 'Cenit', pt: 'Zênite' },
  25: { zh: '昆仑', 'zh-TW': '崑崙', en: 'Kunlun', ja: '崑崙', ko: '곤륜', ru: 'Куньлунь', fr: 'Kunlun', de: 'Kunlun', es: 'Kunlun', pt: 'Kunlun' },
  26: { zh: '蓬莱', 'zh-TW': '蓬萊', en: 'Penglai', ja: '蓬莱', ko: '봉래', ru: 'Пэнлай', fr: 'Penglai', de: 'Penglai', es: 'Penglai', pt: 'Penglai' },
  27: { zh: '鸿蒙', 'zh-TW': '鴻蒙', en: 'Genesis', ja: '鴻蒙', ko: '홍몽', ru: 'Генезис', fr: 'Genèse', de: 'Genesis', es: 'Génesis', pt: 'Gênese' },
  28: { zh: '乾坤', 'zh-TW': '乾坤', en: 'Cosmos', ja: '乾坤', ko: '건곤', ru: 'Космос', fr: 'Cosmos', de: 'Kosmos', es: 'Cosmos', pt: 'Cosmos' },
  29: { zh: '无极', 'zh-TW': '無極', en: 'Infinity', ja: '無極', ko: '무극', ru: 'Вечность', fr: 'Infini', de: 'Unendlich', es: 'Infinito', pt: 'Infinito' },
  30: { zh: '山色', 'zh-TW': '山色', en: 'Shanse', ja: '山色', ko: '산색', ru: 'Шаньсэ', fr: 'Shanse', de: 'Shanse', es: 'Shanse', pt: 'Shanse' },
}

export function formatLevelTitle(
  lang: Language,
  levelInfo?: { nameZh?: string; nameEn?: string; level?: number } | null,
): string {
  if (!levelInfo) return ''
  const lv = Number(levelInfo.level || 0)
  const defMap = lv ? DEFAULT_LEVEL_TITLES_I18N[lv] : undefined
  if (defMap && levelInfo.nameZh === defMap.zh && levelInfo.nameEn === defMap.en) {
    return defMap[lang] || defMap.en
  }
  if (lang === 'zh' || lang === 'zh-TW' || lang === 'ja') {
    return levelInfo.nameZh || levelInfo.nameEn || `LV.${levelInfo.level ?? 1}`
  }
  return levelInfo.nameEn || levelInfo.nameZh || `LV.${levelInfo.level ?? 1}`
}
