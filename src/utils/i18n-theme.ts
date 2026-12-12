import type { Language } from './languages'
import type { ThemeMode, ThemeSkin } from '../hooks/useTheme'

export interface ThemeSkinCopy {
  name: string
  shortName: string
  desc: string
}

export interface ThemeUiCopy {
  panelTitle: string
  triggerAria: string
  mobileButtonLabel: string
  modeHeading: string
  skinHeading: string
  modes: Record<ThemeMode, string>
  skins: Record<ThemeSkin, ThemeSkinCopy>
  accountSectionTitle: string
  accountSectionDesc: string
  localOnlyHint: string
  shortcutHint: string
  adminSettingLabel: string
  adminSettingHint: string
  lightTag: string
  darkTag: string
}

const ZH: ThemeUiCopy = {
  panelTitle: '外观与主题',
  triggerAria: '切换外观主题与明暗模式',
  mobileButtonLabel: '外观',
  modeHeading: '明暗模式',
  skinHeading: '视觉主题',
  modes: {
    auto: '跟随系统',
    light: '浅色',
    dark: '深色',
  },
  skins: {
    swiss: {
      name: '瑞士工业',
      shortName: '瑞士工业',
      desc: '经典高反差纸墨、朱砂橙与直角秩序',
    },
    minimal: {
      name: '极简现代',
      shortName: '极简现代',
      desc: '清爽柔灰微圆角、淡细线与克制靛蓝',
    },
    paper: {
      name: '暖纸书卷',
      shortName: '暖纸书卷',
      desc: '护眼暖纸深咖炭底、松墨绿静谧阅读',
    },
  },
  accountSectionTitle: '界面外观',
  accountSectionDesc: '自由组合 3 套视觉风格与浅色/深色模式，实时生效。',
  localOnlyHint: '偏好保存在当前浏览器，支持电脑与手机分别选用不同主题。',
  shortcutHint: '快捷键 T 快速切换明暗',
  adminSettingLabel: '全站默认外观主题',
  adminSettingHint: '决定新访客首次打开站点时的默认主题；已在浏览器手动切换过的用户不受影响。',
  lightTag: '浅',
  darkTag: '深',
}

const ZH_TW: ThemeUiCopy = {
  panelTitle: '外觀與主題',
  triggerAria: '切換外觀主題與明暗模式',
  mobileButtonLabel: '外觀',
  modeHeading: '明暗模式',
  skinHeading: '視覺主題',
  modes: {
    auto: '跟隨系統',
    light: '淺色',
    dark: '深色',
  },
  skins: {
    swiss: {
      name: '瑞士工業',
      shortName: '瑞士工業',
      desc: '經典高反差紙墨、硃砂橘與直角秩序',
    },
    minimal: {
      name: '極簡現代',
      shortName: '極簡現代',
      desc: '清爽柔灰微圓角、淡細線與克制靛藍',
    },
    paper: {
      name: '暖紙書卷',
      shortName: '暖紙書卷',
      desc: '護眼暖紙深咖炭底、松墨綠靜謐閱讀',
    },
  },
  accountSectionTitle: '介面外觀',
  accountSectionDesc: '自由組合 3 套視覺風格與淺色/深色模式，即時生效。',
  localOnlyHint: '偏好儲存於目前瀏覽器，支援電腦與手機各自選用不同主題。',
  shortcutHint: '快捷鍵 T 快速切換明暗',
  adminSettingLabel: '全站預設外觀主題',
  adminSettingHint: '決定新訪客首次開啟站點時的預設主題；已在瀏覽器手動切換過的使用者不受影響。',
  lightTag: '淺',
  darkTag: '深',
}

const EN: ThemeUiCopy = {
  panelTitle: 'Appearance',
  triggerAria: 'Choose visual theme and color mode',
  mobileButtonLabel: 'Appearance',
  modeHeading: 'Color Mode',
  skinHeading: 'Visual Theme',
  modes: {
    auto: 'System',
    light: 'Light',
    dark: 'Dark',
  },
  skins: {
    swiss: {
      name: 'Swiss Industrial',
      shortName: 'Swiss',
      desc: 'High-contrast ink, vermilion accent & sharp grid',
    },
    minimal: {
      name: 'Minimal Modern',
      shortName: 'Minimal',
      desc: 'Calm slate surfaces, soft corners & quiet indigo',
    },
    paper: {
      name: 'Warm Paper',
      shortName: 'Paper',
      desc: 'Eye-care cream & espresso ink for calm reading',
    },
  },
  accountSectionTitle: 'Appearance',
  accountSectionDesc: 'Mix 3 visual themes with light, dark, or system color mode.',
  localOnlyHint: 'Saved per browser so desktop and mobile can use different themes.',
  shortcutHint: 'Press T to cycle light/dark',
  adminSettingLabel: 'Default Site Visual Theme',
  adminSettingHint: 'Applied to first-time visitors; users who chose a theme locally keep their choice.',
  lightTag: 'L',
  darkTag: 'D',
}

const JA: ThemeUiCopy = {
  panelTitle: '外観とテーマ',
  triggerAria: '外観テーマと明暗モードを切り替え',
  mobileButtonLabel: '外観',
  modeHeading: 'カラーモード',
  skinHeading: 'ビジュアルテーマ',
  modes: {
    auto: 'システム',
    light: 'ライト',
    dark: 'ダーク',
  },
  skins: {
    swiss: {
      name: 'スイス工業',
      shortName: 'スイス工業',
      desc: '高コントラスト紙墨・朱色・端正な直角設計',
    },
    minimal: {
      name: 'ミニマル現代',
      shortName: 'ミニマル',
      desc: '穏やかな灰白・微角丸・控えめな藍色',
    },
    paper: {
      name: '暖紙ブック',
      shortName: '暖紙',
      desc: '目に優しい生成り紙と深煎り炭・松葉緑',
    },
  },
  accountSectionTitle: '画面の外観',
  accountSectionDesc: '3 種類のテーマとライト／ダークモードを自由に組み合わせできます。',
  localOnlyHint: 'このブラウザに保存されるため、PC とスマホで別テーマを選べます。',
  shortcutHint: 'T キーで明暗を素早く切替',
  adminSettingLabel: 'サイト既定のビジュアルテーマ',
  adminSettingHint: '初回訪問者に適用されます。手動で切替済みのユーザー設定は上書きされません。',
  lightTag: '明',
  darkTag: '暗',
}

const KO: ThemeUiCopy = {
  panelTitle: '외관 및 테마',
  triggerAria: '시각 테마 및 밝기 모드 선택',
  mobileButtonLabel: '외관',
  modeHeading: '색상 모드',
  skinHeading: '시각 테마',
  modes: {
    auto: '시스템',
    light: '라이트',
    dark: '다크',
  },
  skins: {
    swiss: {
      name: '스위스 인더스트리얼',
      shortName: '스위스',
      desc: '고대비 종이·먹색, 주황 포인트와 직각 질서',
    },
    minimal: {
      name: '미니멀 모던',
      shortName: '미니멀',
      desc: '차분한 슬레이트, 부드러운 모서리와 절제된 인디고',
    },
    paper: {
      name: '따뜻한 지면',
      shortName: '웜 페이퍼',
      desc: '눈이 편안한 미색 종이·에스프레소 톤과 송녹색',
    },
  },
  accountSectionTitle: '인터페이스 외관',
  accountSectionDesc: '3가지 테마와 라이트/다크/시스템 모드를 즉시 조합할 수 있습니다.',
  localOnlyHint: '현재 브라우저에 저장되어 PC와 모바일에서 서로 다른 테마를 쓸 수 있습니다.',
  shortcutHint: 'T 키로 명암 빠르게 전환',
  adminSettingLabel: '사이트 기본 시각 테마',
  adminSettingHint: '처음 방문하는 사용자에게 적용되며, 직접 테마를 선택한 사용자는 유지됩니다.',
  lightTag: '명',
  darkTag: '암',
}

const RU: ThemeUiCopy = {
  panelTitle: 'Оформление',
  triggerAria: 'Выбрать тему оформления и режим цвета',
  mobileButtonLabel: 'Вид',
  modeHeading: 'Режим цвета',
  skinHeading: 'Тема оформления',
  modes: {
    auto: 'Система',
    light: 'Светлая',
    dark: 'Тёмная',
  },
  skins: {
    swiss: {
      name: 'Швейцарская',
      shortName: 'Швейцар.',
      desc: 'Высокий контраст, киноварь и чёткая сетка',
    },
    minimal: {
      name: 'Минимализм',
      shortName: 'Минимал',
      desc: 'Мягкий графит, скругления и спокойный индиго',
    },
    paper: {
      name: 'Тёплая бумага',
      shortName: 'Бумага',
      desc: 'Комфортная кремовая и кофейная палитра для чтения',
    },
  },
  accountSectionTitle: 'Оформление интерфейса',
  accountSectionDesc: 'Сочетайте 3 визуальные темы со светлым, тёмным или системным режимом.',
  localOnlyHint: 'Сохраняется в этом браузере — на ПК и телефоне можно выбрать разные темы.',
  shortcutHint: 'Клавиша T — переключить свет/тьму',
  adminSettingLabel: 'Тема сайта по умолчанию',
  adminSettingHint: 'Применяется для новых посетителей; личный выбор в браузере не перезаписывается.',
  lightTag: 'С',
  darkTag: 'Т',
}

const FR: ThemeUiCopy = {
  panelTitle: 'Apparence',
  triggerAria: 'Choisir le thème visuel et le mode couleur',
  mobileButtonLabel: 'Apparence',
  modeHeading: 'Mode couleur',
  skinHeading: 'Thème visuel',
  modes: {
    auto: 'Système',
    light: 'Clair',
    dark: 'Sombre',
  },
  skins: {
    swiss: {
      name: 'Suisse Industriel',
      shortName: 'Suisse',
      desc: 'Contraste net, vermillon vif et angles droits',
    },
    minimal: {
      name: 'Minimal Moderne',
      shortName: 'Minimal',
      desc: 'Gris doux, coins arrondis et indigo discret',
    },
    paper: {
      name: 'Papier Chaud',
      shortName: 'Papier',
      desc: 'Crème reposant, encre café et vert pin calme',
    },
  },
  accountSectionTitle: 'Apparence de l’interface',
  accountSectionDesc: 'Combinez 3 styles visuels avec le mode clair, sombre ou système.',
  localOnlyHint: 'Enregistré dans ce navigateur afin de personnaliser ordinateur et mobile séparément.',
  shortcutHint: 'Touche T pour basculer clair/sombre',
  adminSettingLabel: 'Thème visuel par défaut du site',
  adminSettingHint: 'S’applique aux nouveaux visiteurs ; les choix locaux déjà enregistrés restent prioritaires.',
  lightTag: 'C',
  darkTag: 'S',
}

const DE: ThemeUiCopy = {
  panelTitle: 'Erscheinungsbild',
  triggerAria: 'Visuelles Design und Farbmodus wählen',
  mobileButtonLabel: 'Design',
  modeHeading: 'Farbmodus',
  skinHeading: 'Designstil',
  modes: {
    auto: 'System',
    light: 'Hell',
    dark: 'Dunkel',
  },
  skins: {
    swiss: {
      name: 'Schweizer Industrie',
      shortName: 'Schweiz',
      desc: 'Hoher Kontrast, Zinnoberrot und präzise Kanten',
    },
    minimal: {
      name: 'Minimal Modern',
      shortName: 'Minimal',
      desc: 'Sanfte Grautöne, feine Radien und ruhiges Indigo',
    },
    paper: {
      name: 'Warmes Papier',
      shortName: 'Papier',
      desc: 'Augenschonendes Creme, Espresso und Tannengrün',
    },
  },
  accountSectionTitle: 'Erscheinungsbild',
  accountSectionDesc: 'Kombinieren Sie 3 Designstile mit Hell-, Dunkel- oder Systemmodus.',
  localOnlyHint: 'Wird pro Browser gespeichert – Desktop und Mobilgerät können eigene Stile nutzen.',
  shortcutHint: 'Taste T wechselt Hell/Dunkel',
  adminSettingLabel: 'Standard-Designstil der Website',
  adminSettingHint: 'Gilt für Erstbesucher; lokal gespeicherte Nutzerpräferenzen bleiben erhalten.',
  lightTag: 'H',
  darkTag: 'D',
}

const ES: ThemeUiCopy = {
  panelTitle: 'Apariencia',
  triggerAria: 'Elegir tema visual y modo de color',
  mobileButtonLabel: 'Apariencia',
  modeHeading: 'Modo de color',
  skinHeading: 'Tema visual',
  modes: {
    auto: 'Sistema',
    light: 'Claro',
    dark: 'Oscuro',
  },
  skins: {
    swiss: {
      name: 'Suizo Industrial',
      shortName: 'Suizo',
      desc: 'Alto contraste, bermellón y geometría recta',
    },
    minimal: {
      name: 'Minimal Moderno',
      shortName: 'Minimal',
      desc: 'Superficies suaves, bordes sutiles e índigo sereno',
    },
    paper: {
      name: 'Papel Cálido',
      shortName: 'Papel',
      desc: 'Crema y café reposados con verde pino para leer',
    },
  },
  accountSectionTitle: 'Apariencia',
  accountSectionDesc: 'Combina 3 estilos visuales con modo claro, oscuro o del sistema.',
  localOnlyHint: 'Se guarda en este navegador para elegir estilos distintos en PC y móvil.',
  shortcutHint: 'Tecla T para alternar claro/oscuro',
  adminSettingLabel: 'Tema visual predeterminado del sitio',
  adminSettingHint: 'Se aplica a nuevos visitantes; quienes eligieron un tema local mantienen su preferencia.',
  lightTag: 'C',
  darkTag: 'O',
}

const PT: ThemeUiCopy = {
  panelTitle: 'Aparência',
  triggerAria: 'Escolher tema visual e modo de cor',
  mobileButtonLabel: 'Aparência',
  modeHeading: 'Modo de cor',
  skinHeading: 'Tema visual',
  modes: {
    auto: 'Sistema',
    light: 'Claro',
    dark: 'Escuro',
  },
  skins: {
    swiss: {
      name: 'Suíço Industrial',
      shortName: 'Suíço',
      desc: 'Alto contraste, vermelhão e cantos precisos',
    },
    minimal: {
      name: 'Minimal Moderno',
      shortName: 'Minimal',
      desc: 'Cinza suave, cantos leves e índigo discreto',
    },
    paper: {
      name: 'Papel Quente',
      shortName: 'Papel',
      desc: 'Creme e café suaves com verde pinho para leitura',
    },
  },
  accountSectionTitle: 'Aparência da interface',
  accountSectionDesc: 'Combine 3 temas visuais com modo claro, escuro ou do sistema.',
  localOnlyHint: 'Salvo neste navegador para usar temas diferentes no computador e no celular.',
  shortcutHint: 'Tecla T alterna claro/escuro',
  adminSettingLabel: 'Tema visual padrão do site',
  adminSettingHint: 'Aplicado a novos visitantes; escolhas salvas localmente no navegador são preservadas.',
  lightTag: 'C',
  darkTag: 'E',
}

export const THEME_UI_I18N: Record<Language, ThemeUiCopy> = {
  zh: ZH,
  'zh-TW': ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
  ru: RU,
  fr: FR,
  de: DE,
  es: ES,
  pt: PT,
}

export function getThemeUiCopy(language: Language): ThemeUiCopy {
  return THEME_UI_I18N[language] ?? EN
}
