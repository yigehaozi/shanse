import {
  LANGUAGE_CODES,
  LANGUAGE_LIST,
  LANGUAGE_META,
  detectBrowserLanguage,
  getBrandDisplayName,
  getLocaleTag,
  isSupportedLanguage,
  resolveLanguage,
  type Language,
  type LanguageMeta,
  type LanguagePreference,
} from './languages'

export {
  LANGUAGE_CODES,
  LANGUAGE_LIST,
  LANGUAGE_META,
  detectBrowserLanguage,
  getBrandDisplayName,
  getLocaleTag,
  isSupportedLanguage,
  resolveLanguage,
  type Language,
  type LanguageMeta,
  type LanguagePreference,
}

export const SITE_URL = 'https://example.com/'

export const CONTACTS = {
  wechat: '',
  email: '',
} as const

export type SigilKind =
  | 'torus-link'
  | 'singularity'
  | 'lattice'
  | 'icosahedron'
  | 'star-prism'
  | 'helix'
  | 'gyro-rings'
  | 'torus-knot'
  | 'crystal'

export type LocalizedText = Record<Language, string>

export interface DomainArtifact {
  id: string
  index: string
  domain: string
  stem: string
  tld: string
  href: string
  sigil: SigilKind
  tag: LocalizedText
  note: LocalizedText
}

export const DOMAIN_COLLECTION: readonly DomainArtifact[] = [
  {
    id: 'shanse-dev',
    index: '01',
    domain: 'SHANSE.DEV',
    stem: 'SHANSE',
    tld: '.DEV',
    href: 'https://example.com',
    sigil: 'torus-link',
    tag: {
      "en": "Flagship",
      "zh": "品牌主标",
      "zh-TW": "品牌主標",
      "ja": "フラッグシップ",
      "ko": "플래그십",
      "ru": "Флагман",
      "fr": "Phare",
      "de": "Leitmotiv",
      "es": "Insignia",
      "pt": "Principal"
},
    note: {
      "en": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.",
      "zh": "山色开源数字空间示例藏品，双环交织象征内容与社区的恒久共振。",
      "zh-TW": "山色開源數位空間範例藏品，雙環交織象徵內容與社群的恆久共振。",
      "ja": "山色オープンソース空間の象徴的な収蔵標本。交差する二重リングが執筆と対話の響きを表します。",
      "ko": "산색 오픈소스 공간의 대표 표본으로, 맞물린 이중 링이 글쓰기와 커뮤니티의 공명을 상징합니다.",
      "ru": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.",
      "fr": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.",
      "de": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.",
      "es": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community.",
      "pt": "Flagship specimen for Shanse — interlocking rings symbolizing enduring writing and community."
},
  },
  {
    id: '01-example',
    index: '02',
    domain: '01.EXAMPLE',
    stem: '01',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'singularity',
    tag: {
      "en": "Origin",
      "zh": "数字原点",
      "zh-TW": "數字原點",
      "ja": "原点",
      "ko": "원점",
      "ru": "Начало",
      "fr": "Origine",
      "de": "Ursprung",
      "es": "Origen",
      "pt": "Origem"
},
    note: {
      "en": "Minimal two-digit origin specimen compressed to essential geometry.",
      "zh": "极简双位数字标识示例，落笔即止，清晰利落。",
      "zh-TW": "極簡雙位數字標識範例，落筆即止，清晰俐落。",
      "ja": "最小限の二桁数字を純粋な幾何構造へ凝縮した標本。",
      "ko": "최소한의 두 자리 숫자를 본질적 기하 구조로 응축한 표본.",
      "ru": "Minimal two-digit origin specimen compressed to essential geometry.",
      "fr": "Minimal two-digit origin specimen compressed to essential geometry.",
      "de": "Minimal two-digit origin specimen compressed to essential geometry.",
      "es": "Minimal two-digit origin specimen compressed to essential geometry.",
      "pt": "Minimal two-digit origin specimen compressed to essential geometry."
},
  },
  {
    id: 'grid-example',
    index: '03',
    domain: 'GRID.EXAMPLE',
    stem: 'GRID',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'lattice',
    tag: {
      "en": "Swiss Grid",
      "zh": "秩序网格",
      "zh-TW": "秩序網格",
      "ja": "グリッド",
      "ko": "스위스 그리드",
      "ru": "Сетка",
      "fr": "Grille",
      "de": "Raster",
      "es": "Retícula",
      "pt": "Grade"
},
    note: {
      "en": "Architectural lattice inspired by Swiss grid proportions and orthogonal order.",
      "zh": "以建筑网格与正交结构为灵感的多维立方体展品示例。",
      "zh-TW": "以建築網格與正交結構為靈感的多維立方體展品範例。",
      "ja": "建築グリッドと直交秩序に着想を得た立体格子モデル。",
      "ko": "건축적 그리드와 직교 질서에서 영감을 받은 입체 격자 모델.",
      "ru": "Architectural lattice inspired by Swiss grid proportions and orthogonal order.",
      "fr": "Architectural lattice inspired by Swiss grid proportions and orthogonal order.",
      "de": "Architectural lattice inspired by Swiss grid proportions and orthogonal order.",
      "es": "Architectural lattice inspired by Swiss grid proportions and orthogonal order.",
      "pt": "Architectural lattice inspired by Swiss grid proportions and orthogonal order."
},
  },
  {
    id: 'mono-example',
    index: '04',
    domain: 'MONO.EXAMPLE',
    stem: 'MONO',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'icosahedron',
    tag: {
      "en": "Monolith",
      "zh": "单色雕塑",
      "zh-TW": "單色雕塑",
      "ja": "モノリス",
      "ko": "모놀리스",
      "ru": "Монолит",
      "fr": "Monolithe",
      "de": "Monolith",
      "es": "Monolito",
      "pt": "Monólito"
},
    note: {
      "en": "Geodesic icosahedron meeting typographic restraint and monospace clarity.",
      "zh": "二十面体几何核与等宽排版秩序交汇的示例藏品。",
      "zh-TW": "二十面體幾何核與等寬排版秩序交匯的範例藏品。",
      "ja": "正二十面体の幾何核と等幅タイポグラフィの明晰さが交差する標本。",
      "ko": "정이십면체 기하 핵과 고정폭 타이포그래피의 명료함이 만나는 표본.",
      "ru": "Geodesic icosahedron meeting typographic restraint and monospace clarity.",
      "fr": "Geodesic icosahedron meeting typographic restraint and monospace clarity.",
      "de": "Geodesic icosahedron meeting typographic restraint and monospace clarity.",
      "es": "Geodesic icosahedron meeting typographic restraint and monospace clarity.",
      "pt": "Geodesic icosahedron meeting typographic restraint and monospace clarity."
},
  },
  {
    id: 'light-example',
    index: '05',
    domain: 'LIGHT.EXAMPLE',
    stem: 'LIGHT',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'star-prism',
    tag: {
      "en": "Luminous",
      "zh": "微光棱镜",
      "zh-TW": "微光稜鏡",
      "ja": "微光プリズム",
      "ko": "미광 프리즘",
      "ru": "Сияние",
      "fr": "Lumineux",
      "de": "Leuchtend",
      "es": "Luminoso",
      "pt": "Luminoso"
},
    note: {
      "en": "A quiet prism of light suspended in negative space.",
      "zh": "如暗夜中浮现的一束星棱微光，轻盈而富有叙事感。",
      "zh-TW": "如暗夜中浮現的一束星稜微光，輕盈而富有敘事感。",
      "ja": "静かな余白に浮かぶ一筋の光を表現した星型プリズム。",
      "ko": "고요한 여백 속에 떠 있는 한 줄기 빛을 형상화한 프리즘.",
      "ru": "A quiet prism of light suspended in negative space.",
      "fr": "A quiet prism of light suspended in negative space.",
      "de": "A quiet prism of light suspended in negative space.",
      "es": "A quiet prism of light suspended in negative space.",
      "pt": "A quiet prism of light suspended in negative space."
},
  },
  {
    id: 'voice-example',
    index: '06',
    domain: 'VOICE.EXAMPLE',
    stem: 'VOICE',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'helix',
    tag: {
      "en": "Cadence",
      "zh": "双螺旋韵",
      "zh-TW": "雙螺旋韻",
      "ja": "二重螺旋",
      "ko": "이중 나선",
      "ru": "Каденция",
      "fr": "Cadence",
      "de": "Kadenz",
      "es": "Cadencia",
      "pt": "Cadência"
},
    note: {
      "en": "Twin helix embodying continuous dialogue and clear cadence.",
      "zh": "双螺旋结构化形思想的往复对话与长久共鸣。",
      "zh-TW": "雙螺旋結構化形思想的往復對話與長久共鳴。",
      "ja": "絶え間ない対話と明快なリズムを象る二重螺旋。",
      "ko": "끊임없는 대화와 맑은 운율을 상징하는 이중 나선.",
      "ru": "Twin helix embodying continuous dialogue and clear cadence.",
      "fr": "Twin helix embodying continuous dialogue and clear cadence.",
      "de": "Twin helix embodying continuous dialogue and clear cadence.",
      "es": "Twin helix embodying continuous dialogue and clear cadence.",
      "pt": "Twin helix embodying continuous dialogue and clear cadence."
},
  },
  {
    id: 'axis-example',
    index: '07',
    domain: 'AXIS.EXAMPLE',
    stem: 'AXIS',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'gyro-rings',
    tag: {
      "en": "Meridian",
      "zh": "三环经纬",
      "zh-TW": "三環經緯",
      "ja": "子午線",
      "ko": "자오선",
      "ru": "Меридиан",
      "fr": "Méridien",
      "de": "Meridian",
      "es": "Meridiano",
      "pt": "Meridiano"
},
    note: {
      "en": "Tri-ring gyroscopic balance anchored on clean spatial symmetry.",
      "zh": "三轴陀螺经纬环，比例克制，兼具平衡感与空间张力。",
      "zh-TW": "三軸陀螺經緯環，比例克制，兼具平衡感與空間張力。",
      "ja": "端正な空間対称性を宿す三軸ジャイロリング。",
      "ko": "절제된 공간 대칭을 담은 3축 자이로 링.",
      "ru": "Tri-ring gyroscopic balance anchored on clean spatial symmetry.",
      "fr": "Tri-ring gyroscopic balance anchored on clean spatial symmetry.",
      "de": "Tri-ring gyroscopic balance anchored on clean spatial symmetry.",
      "es": "Tri-ring gyroscopic balance anchored on clean spatial symmetry.",
      "pt": "Tri-ring gyroscopic balance anchored on clean spatial symmetry."
},
  },
  {
    id: 'cloud-example',
    index: '08',
    domain: 'CLOUD.EXAMPLE',
    stem: 'CLOUD',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'torus-knot',
    tag: {
      "en": "Cloud Craft",
      "zh": "云端纽结",
      "zh-TW": "雲端紐結",
      "ja": "クラウド工芸",
      "ko": "클라우드 공예",
      "ru": "Облачный узел",
      "fr": "Esprit cloud",
      "de": "Cloud-Kunst",
      "es": "Arte nube",
      "pt": "Arte nuvem"
},
    note: {
      "en": "Continuous torus knot celebrating resilient self-hosted craft.",
      "zh": "连续闭合的环面纽结，致敬自托管与开源云端工艺。",
      "zh-TW": "連續閉合的環面紐結，致敬自託管與開源雲端工藝。",
      "ja": "セルフホストとオープンソースの確かな手仕事を讃えるトーラス結び目。",
      "ko": "셀프 호스팅과 오픈소스 장인정신을 기리는 토러스 매듭.",
      "ru": "Continuous torus knot celebrating resilient self-hosted craft.",
      "fr": "Continuous torus knot celebrating resilient self-hosted craft.",
      "de": "Continuous torus knot celebrating resilient self-hosted craft.",
      "es": "Continuous torus knot celebrating resilient self-hosted craft.",
      "pt": "Continuous torus knot celebrating resilient self-hosted craft."
},
  },
  {
    id: 'prism-example',
    index: '09',
    domain: 'PRISM.EXAMPLE',
    stem: 'PRISM',
    tld: '.EXAMPLE',
    href: 'https://example.com',
    sigil: 'crystal',
    tag: {
      "en": "Faceted",
      "zh": "晶体折射",
      "zh-TW": "晶體折射",
      "ja": "結晶プリズム",
      "ko": "크리스탈",
      "ru": "Кристалл",
      "fr": "Cristal",
      "de": "Kristall",
      "es": "Cristal",
      "pt": "Cristal"
},
    note: {
      "en": "Faceted architectural crystal — freely editable or replaceable in the Admin console.",
      "zh": "六棱建筑晶体示例，站长可在后台藏品管理中自由增删替换。",
      "zh-TW": "六稜建築晶體範例，站長可在後台藏品管理中自由增刪替換。",
      "ja": "管理画面から自由に編集・差し替え可能な六角結晶プリズム標本。",
      "ko": "관리자 콘솔에서 자유롭게 수정·교체할 수 있는 육각 크리스탈 표본.",
      "ru": "Faceted architectural crystal — freely editable or replaceable in the Admin console.",
      "fr": "Faceted architectural crystal — freely editable or replaceable in the Admin console.",
      "de": "Faceted architectural crystal — freely editable or replaceable in the Admin console.",
      "es": "Faceted architectural crystal — freely editable or replaceable in the Admin console.",
      "pt": "Faceted architectural crystal — freely editable or replaceable in the Admin console."
},
  },
] as const

export interface TranslationDictionary {
  description: string
  nav: {
    overview: string
    observatory: string
    collection: string
    guestbook: string
    short: {
      overview: string
      observatory: string
      collection: string
      guestbook: string
    }
    navigationLabel: string
    backToTop: string
  }
  languageMenu: {
    title: string
    auto: string
    autoBadge: string
    selectAria: string
  }
  hero: {
    specIndex: string
    specMeta: string
    subtitle: string
    nextCue: string
    dotTitle: string
  }
  stats: {
    searchRegions: string
    noRegionsMatch: string
    clearFocus: string
  }
  domains: {
    prevCard: string
    nextCard: string
    copyDomain: string
    visitDomain: string
    copyAria: (domain: string) => string
    visitAria: (domain: string) => string
  }
  guestbook: {
    writeButton: string
  }
  share: {
    button: string
    ariaLabel: string
    eyebrow: string
    title: string
    shareText: string
    copyLink: string
    copyText: string
    nativeShare: string
    wechatHint: string
    qrLabel: string
    weibo: string
  }
  globe: {
    ariaLabel: string
    dotMatrixAriaLabel: string
    noVisits: string
    releaseLock: string
  }
  chunkError: {
    message: string
    retry: string
  }
  emojiError: string
  adminTools: {
    pageSettings: string
    changeTheme: string
  }
  copyWechat: string
  copied: string
  copyFailed: string
  closeFeedback: string
  langSwitched: string
  langAutoSwitched: (nativeName: string) => string
  footerEmail: string
  statVisitors: string
  statCountries: string
  statViews: string
  countryViewsLoading: string
  countryViewsUnavailable: string
  countryViewsEmpty: string
  countryUnknown: string
  themeAuto: string
  themeLight: string
  themeDark: string
  footer: string
}

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    description:
      'Shanse (Shanse) — Independent essays, forum, rare doubled-letter domains & global visitor traces.',
    nav: {
      overview: 'Origin',
      observatory: 'Regions',
      collection: 'Archive',
      guestbook: 'Ledger',
      short: {
        overview: 'ORIG',
        observatory: 'DATA',
        collection: 'ARCH',
        guestbook: 'NOTE',
      },
      navigationLabel: 'Spatial modes',
      backToTop: 'Return to origin',
    },
    languageMenu: {
      title: 'Language',
      auto: 'Auto',
      autoBadge: 'AUTO',
      selectAria: 'Select language',
    },
    hero: {
      specIndex: 'INDEX 01 / 07',
      specMeta: '5 CHARS · 2 LETTERS · ISO .SS',
      subtitle: 'One of seven doubled-letter ccTLDs on Earth.',
      nextCue: '02 REGIONS',
      dotTitle: 'Leave a trace',
    },
    stats: {
      searchRegions: 'Filter region…',
      noRegionsMatch: 'No matching regions.',
      clearFocus: 'Reset',
    },
    domains: {
      prevCard: 'Previous',
      nextCard: 'Next',
      copyDomain: 'Copy',
      visitDomain: 'Visit',
      copyAria: (domain: string) => `Copy ${domain}`,
      visitAria: (domain: string) => `Open ${domain} in a new tab`,
    },
    guestbook: {
      writeButton: 'Write a trace',
    },
    share: {
      button: 'Share',
      ariaLabel: 'Share Shanse',
      eyebrow: 'SHARE',
      title: 'Share Shanse',
      shareText: 'Shanse (Shanse) — Essays, forum, rare domains & traces across the wire.',
      copyLink: 'Copy Link',
      copyText: 'Copy share text',
      nativeShare: 'System Share',
      wechatHint: 'Scan with WeChat to share',
      qrLabel: 'QR code for https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Interactive 3D visitor globe',
      dotMatrixAriaLabel: 'Interactive 3D visitor globe',
      noVisits: 'No visits',
      releaseLock: 'Release lock',
    },
    chunkError: {
      message: 'Failed to load this module.',
      retry: 'Retry',
    },
    emojiError: 'Could not load emoji. Please reopen.',
    adminTools: {
      pageSettings: 'Page settings',
      changeTheme: 'Change theme',
    },
    copyWechat: 'WeChat',
    copied: 'Copied',
    copyFailed: 'Copy failed. Please copy manually.',
    closeFeedback: 'Close',
    langSwitched: 'Language: English',
    langAutoSwitched: (nativeName: string) => `Language: Auto (${nativeName})`,
    footerEmail: 'Email',
    statVisitors: 'Visitors',
    statCountries: 'Regions',
    statViews: 'Views',
    countryViewsLoading: 'Syncing telemetry…',
    countryViewsUnavailable: 'Regional breakdown is temporarily unavailable.',
    countryViewsEmpty: 'No regional visits recorded yet.',
    countryUnknown: 'Unknown Region',
    themeAuto: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    footer: '©26',
  },

  zh: {
    description:
      '山色（Shanse）—— 山色有无中，独立写作、社区论坛、稀有双字母域名藏品与全球访客观测台。',
    nav: {
      overview: '原点',
      observatory: '足迹',
      collection: '藏品',
      guestbook: '留言',
      short: {
        overview: '原点',
        observatory: '足迹',
        collection: '藏品',
        guestbook: '留言',
      },
      navigationLabel: '空间视图切换',
      backToTop: '回到原点',
    },
    languageMenu: {
      title: '语言',
      auto: '自动检测',
      autoBadge: '自动',
      selectAria: '选择语言',
    },
    hero: {
      specIndex: '编号 01 / 07',
      specMeta: '5 字符 · 2 字母 · 重叠国别后缀',
      subtitle: '全球仅存 7 个重叠字母国别后缀之一。',
      nextCue: '02 全球足迹',
      dotTitle: '留下印记',
    },
    stats: {
      searchRegions: '筛选国家或地区…',
      noRegionsMatch: '未找到匹配的地区',
      clearFocus: '重置',
    },
    domains: {
      prevCard: '上一枚',
      nextCard: '下一枚',
      copyDomain: '复制',
      visitDomain: '访问',
      copyAria: (domain: string) => `复制域名 ${domain}`,
      visitAria: (domain: string) => `在新标签页访问 ${domain}`,
    },
    guestbook: {
      writeButton: '留下一句',
    },
    share: {
      button: '分享',
      ariaLabel: '分享 山色',
      eyebrow: '分享',
      title: '分享 山色',
      shareText: '山色（Shanse）—— 山色有无中 · 独立写作、论坛与全球足迹',
      copyLink: '复制链接',
      copyText: '复制分享文案',
      nativeShare: '调用系统分享',
      wechatHint: '微信扫一扫 · 转发好友或朋友圈',
      qrLabel: 'https://example.com/ 分享二维码',
      weibo: '微博',
    },
    globe: {
      ariaLabel: '交互式 3D 全球访客地球',
      dotMatrixAriaLabel: '交互式 3D 全球访客点阵地球',
      noVisits: '暂无访问',
      releaseLock: '点击取消锁定',
    },
    chunkError: {
      message: '模块加载失败，请重试。',
      retry: '重新加载',
    },
    emojiError: '表情加载失败，请重新打开。',
    adminTools: {
      pageSettings: '页面设置',
      changeTheme: '切换主题',
    },
    copyWechat: '微信',
    copied: '已复制',
    copyFailed: '复制失败，请手动复制',
    closeFeedback: '关闭',
    langSwitched: '已切换至简体中文',
    langAutoSwitched: (nativeName: string) => `语言：自动（${nativeName}）`,
    footerEmail: '邮箱',
    statVisitors: '访客',
    statCountries: '地区',
    statViews: '浏览',
    countryViewsLoading: '正在同步数据…',
    countryViewsUnavailable: '地区明细暂不可用，稍后自动重试。',
    countryViewsEmpty: '暂无地区访问记录。',
    countryUnknown: '未知地区',
    themeAuto: '跟随系统',
    themeLight: '浅色',
    themeDark: '深色',
    footer: '©26',
  },

  'zh-TW': {
    description:
      '山色（Shanse）—— 山色有無中，獨立寫作、社群論壇、稀有雙字母網域藏品與全球訪客觀測台。',
    nav: {
      overview: '原點',
      observatory: '足跡',
      collection: '藏品',
      guestbook: '留言',
      short: {
        overview: '原點',
        observatory: '足跡',
        collection: '藏品',
        guestbook: '留言',
      },
      navigationLabel: '空間視圖切換',
      backToTop: '回到原點',
    },
    languageMenu: {
      title: '語言',
      auto: '自動偵測',
      autoBadge: '自動',
      selectAria: '選擇語言',
    },
    hero: {
      specIndex: '編號 01 / 07',
      specMeta: '5 字元 · 2 字母 · 重疊國別後綴',
      subtitle: '全球僅存 7 個重疊字母國別後綴之一。',
      nextCue: '02 全球足跡',
      dotTitle: '留下印記',
    },
    stats: {
      searchRegions: '篩選國家或地區…',
      noRegionsMatch: '找不到符合的地區',
      clearFocus: '重設',
    },
    domains: {
      prevCard: '上一枚',
      nextCard: '下一枚',
      copyDomain: '複製',
      visitDomain: '造訪',
      copyAria: (domain: string) => `複製網域 ${domain}`,
      visitAria: (domain: string) => `在新分頁造訪 ${domain}`,
    },
    guestbook: {
      writeButton: '留下一句',
    },
    share: {
      button: '分享',
      ariaLabel: '分享 山色',
      eyebrow: '分享',
      title: '分享 山色',
      shareText: '山色（Shanse）—— 山色有無中 · 獨立寫作、論壇與全球足跡',
      copyLink: '複製連結',
      copyText: '複製分享文案',
      nativeShare: '使用系統分享',
      wechatHint: '微信掃一掃 · 轉發好友或動態',
      qrLabel: 'https://example.com/ 分享二維碼',
      weibo: '微博',
    },
    globe: {
      ariaLabel: '互動式 3D 全球訪客地球',
      dotMatrixAriaLabel: '互動式 3D 全球訪客點陣地球',
      noVisits: '暫無造訪',
      releaseLock: '點擊取消鎖定',
    },
    chunkError: {
      message: '模組載入失敗，請重試。',
      retry: '重新載入',
    },
    emojiError: '表情載入失敗，請重新開啟。',
    adminTools: {
      pageSettings: '頁面設定',
      changeTheme: '切換主題',
    },
    copyWechat: '微信',
    copied: '已複製',
    copyFailed: '複製失敗，請手動複製',
    closeFeedback: '關閉',
    langSwitched: '已切換至繁體中文',
    langAutoSwitched: (nativeName: string) => `語言：自動（${nativeName}）`,
    footerEmail: '信箱',
    statVisitors: '訪客',
    statCountries: '地區',
    statViews: '瀏覽',
    countryViewsLoading: '正在同步資料…',
    countryViewsUnavailable: '地區明細暫時無法取得，稍後自動重試。',
    countryViewsEmpty: '暫無地區造訪紀錄。',
    countryUnknown: '未知地區',
    themeAuto: '跟隨系統',
    themeLight: '淺色',
    themeDark: '深色',
    footer: '©26',
  },

  ja: {
    description:
      '山色（Shanse）— 独立コラム、コミュニティフォーラム、希少ドメイン収蔵と世界の訪問記録。',
    nav: {
      overview: '原点',
      observatory: '地域',
      collection: '蔵品',
      guestbook: '記帳',
      short: {
        overview: '原点',
        observatory: '地域',
        collection: '蔵品',
        guestbook: '記帳',
      },
      navigationLabel: 'ビュー切替',
      backToTop: '原点へ戻る',
    },
    languageMenu: {
      title: '言語',
      auto: '自動検出',
      autoBadge: '自動',
      selectAria: '言語を選択',
    },
    hero: {
      specIndex: 'INDEX 01 / 07',
      specMeta: '5文字 · 2アルファベット · ISO .SS',
      subtitle: '世界に7つだけの重複文字ccTLDのひとつ。',
      nextCue: '02 訪問地域',
      dotTitle: '足跡を残す',
    },
    stats: {
      searchRegions: '国・地域を絞り込む…',
      noRegionsMatch: '一致する地域が見つかりません。',
      clearFocus: '解除',
    },
    domains: {
      prevCard: '前へ',
      nextCard: '次へ',
      copyDomain: 'コピー',
      visitDomain: '開く',
      copyAria: (domain: string) => `${domain} をコピー`,
      visitAria: (domain: string) => `${domain} を新しいタブで開く`,
    },
    guestbook: {
      writeButton: 'ひとこと残す',
    },
    share: {
      button: '共有',
      ariaLabel: '山色 を共有',
      eyebrow: '共有',
      title: '山色 を共有',
      shareText: '山色（Shanse）— 山色有無中 · 独立コラム・フォーラム・世界の足跡',
      copyLink: 'リンクをコピー',
      copyText: '紹介文をコピー',
      nativeShare: 'システム共有',
      wechatHint: 'WeChat でスキャンして共有',
      qrLabel: 'https://example.com/ の QR コード',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'インタラクティブ 3D 訪問者地球儀',
      dotMatrixAriaLabel: 'インタラクティブ 3D 訪問者ドット地球儀',
      noVisits: '訪問記録なし',
      releaseLock: '選択を解除',
    },
    chunkError: {
      message: 'モジュールの読み込みに失敗しました。',
      retry: '再試行',
    },
    emojiError: '絵文字を読み込めませんでした。もう一度開いてください。',
    adminTools: {
      pageSettings: 'ページ設定',
      changeTheme: 'テーマを切替',
    },
    copyWechat: 'WeChat',
    copied: 'コピーしました',
    copyFailed: 'コピーに失敗しました。手動でコピーしてください。',
    closeFeedback: '閉じる',
    langSwitched: '言語：日本語',
    langAutoSwitched: (nativeName: string) => `言語：自動（${nativeName}）`,
    footerEmail: 'メール',
    statVisitors: '訪問者',
    statCountries: '地域',
    statViews: '閲覧数',
    countryViewsLoading: 'データを同期中…',
    countryViewsUnavailable: '地域別データは一時的に利用できません。',
    countryViewsEmpty: '地域の訪問記録はまだありません。',
    countryUnknown: '不明な地域',
    themeAuto: 'システム',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    footer: '©26',
  },

  ko: {
    description:
      'Shanse (Shanse) — 독립 에세이, 커뮤니티 포럼, 희귀 도메인 컬렉션과 글로벌 방문 기록.',
    nav: {
      overview: '원점',
      observatory: '지역',
      collection: '소장품',
      guestbook: '방명록',
      short: {
        overview: '원점',
        observatory: '지역',
        collection: '소장',
        guestbook: '방명',
      },
      navigationLabel: '화면 전환',
      backToTop: '원점으로 돌아가기',
    },
    languageMenu: {
      title: '언어',
      auto: '자동 감지',
      autoBadge: '자동',
      selectAria: '언어 선택',
    },
    hero: {
      specIndex: 'INDEX 01 / 07',
      specMeta: '5글자 · 2알파벳 · ISO .SS',
      subtitle: '전 세계 단 7개뿐인 중복 문자 국가 도메인 중 하나.',
      nextCue: '02 방문 지역',
      dotTitle: '흔적 남기기',
    },
    stats: {
      searchRegions: '국가 또는 지역 검색…',
      noRegionsMatch: '일치하는 지역이 없습니다.',
      clearFocus: '초기화',
    },
    domains: {
      prevCard: '이전',
      nextCard: '다음',
      copyDomain: '복사',
      visitDomain: '방문',
      copyAria: (domain: string) => `${domain} 복사`,
      visitAria: (domain: string) => `새 탭에서 ${domain} 열기`,
    },
    guestbook: {
      writeButton: '한 줄 남기기',
    },
    share: {
      button: '공유',
      ariaLabel: 'Shanse 공유',
      eyebrow: '공유',
      title: 'Shanse 공유하기',
      shareText: 'Shanse (Shanse) — 독립 에세이, 포럼, 희귀 도메인과 글로벌 발자취.',
      copyLink: '링크 복사',
      copyText: '공유 문구 복사',
      nativeShare: '시스템 공유',
      wechatHint: 'WeChat으로 스캔하여 공유',
      qrLabel: 'https://example.com/ QR 코드',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: '인터랙티브 3D 방문자 지구본',
      dotMatrixAriaLabel: '인터랙티브 3D 방문자 도트 지구본',
      noVisits: '방문 기록 없음',
      releaseLock: '고정 해제',
    },
    chunkError: {
      message: '모듈을 불러오지 못했습니다.',
      retry: '다시 시도',
    },
    emojiError: '이모지를 불러올 수 없습니다. 다시 열어 주세요.',
    adminTools: {
      pageSettings: '페이지 설정',
      changeTheme: '테마 전환',
    },
    copyWechat: 'WeChat',
    copied: '복사됨',
    copyFailed: '복사에 실패했습니다. 직접 복사해 주세요.',
    closeFeedback: '닫기',
    langSwitched: '언어: 한국어',
    langAutoSwitched: (nativeName: string) => `언어: 자동 (${nativeName})`,
    footerEmail: '이메일',
    statVisitors: '방문자',
    statCountries: '지역',
    statViews: '조회수',
    countryViewsLoading: '데이터 동기화 중…',
    countryViewsUnavailable: '지역별 통계를 일시적으로 불러올 수 없습니다.',
    countryViewsEmpty: '아직 기록된 지역 방문이 없습니다.',
    countryUnknown: '알 수 없는 지역',
    themeAuto: '시스템',
    themeLight: '라이트',
    themeDark: '다크',
    footer: '©26',
  },

  ru: {
    description:
      'Shanse (Shanse) — Независимые эссе, форум, редкие домены и карта посетителей.',
    nav: {
      overview: 'Исток',
      observatory: 'Регионы',
      collection: 'Архив',
      guestbook: 'Записи',
      short: {
        overview: 'ИСТОК',
        observatory: 'ЗОНЫ',
        collection: 'АРХИВ',
        guestbook: 'КНИГА',
      },
      navigationLabel: 'Разделы',
      backToTop: 'К началу',
    },
    languageMenu: {
      title: 'Язык',
      auto: 'Авто',
      autoBadge: 'АВТО',
      selectAria: 'Выбрать язык',
    },
    hero: {
      specIndex: 'ИНДЕКС 01 / 07',
      specMeta: '5 СИМВ. · 2 БУКВЫ · ISO .SS',
      subtitle: 'Один из семи доменов стран с удвоенной буквой в мире.',
      nextCue: '02 РЕГИОНЫ',
      dotTitle: 'Оставить след',
    },
    stats: {
      searchRegions: 'Поиск региона…',
      noRegionsMatch: 'Совпадений не найдено.',
      clearFocus: 'Сброс',
    },
    domains: {
      prevCard: 'Назад',
      nextCard: 'Далее',
      copyDomain: 'Копия',
      visitDomain: 'Открыть',
      copyAria: (domain: string) => `Скопировать ${domain}`,
      visitAria: (domain: string) => `Открыть ${domain} в новой вкладке`,
    },
    guestbook: {
      writeButton: 'Оставить след',
    },
    share: {
      button: 'Поделиться',
      ariaLabel: 'Поделиться Shanse',
      eyebrow: 'ПОДЕЛИТЬСЯ',
      title: 'Поделиться Shanse',
      shareText: 'Shanse (Shanse) — Эссе, форум, редкие домены и следы по всему миру.',
      copyLink: 'Копировать',
      copyText: 'Копировать текст',
      nativeShare: 'Системное меню',
      wechatHint: 'Сканируйте в WeChat, чтобы поделиться',
      qrLabel: 'QR-код для https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Интерактивный 3D-глобус посетителей',
      dotMatrixAriaLabel: 'Интерактивный 3D-глобус посетителей',
      noVisits: 'Нет визитов',
      releaseLock: 'Снять выбор',
    },
    chunkError: {
      message: 'Не удалось загрузить модуль.',
      retry: 'Повторить',
    },
    emojiError: 'Не удалось загрузить эмодзи. Откройте снова.',
    adminTools: {
      pageSettings: 'Настройки страницы',
      changeTheme: 'Сменить тему',
    },
    copyWechat: 'WeChat',
    copied: 'Скопировано',
    copyFailed: 'Не удалось скопировать. Скопируйте вручную.',
    closeFeedback: 'Закрыть',
    langSwitched: 'Язык: Русский',
    langAutoSwitched: (nativeName: string) => `Язык: Авто (${nativeName})`,
    footerEmail: 'Почта',
    statVisitors: 'Гости',
    statCountries: 'Регионы',
    statViews: 'Показы',
    countryViewsLoading: 'Синхронизация данных…',
    countryViewsUnavailable: 'Статистика по регионам временно недоступна.',
    countryViewsEmpty: 'Визитов по регионам пока нет.',
    countryUnknown: 'Неизвестный регион',
    themeAuto: 'Система',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    footer: '©26',
  },

  fr: {
    description:
      'Shanse (Shanse) — Essais indépendants, forum, domaines rares et traces mondiales.',
    nav: {
      overview: 'Origine',
      observatory: 'Régions',
      collection: 'Archive',
      guestbook: 'Registre',
      short: {
        overview: 'ORIG',
        observatory: 'ZONE',
        collection: 'ARCH',
        guestbook: 'NOTE',
      },
      navigationLabel: 'Modes spatiaux',
      backToTop: 'Retour à l’origine',
    },
    languageMenu: {
      title: 'Langue',
      auto: 'Auto',
      autoBadge: 'AUTO',
      selectAria: 'Choisir la langue',
    },
    hero: {
      specIndex: 'INDEX 01 / 07',
      specMeta: '5 CAR. · 2 LETTRES · ISO .SS',
      subtitle: 'L’une des sept extensions pays à lettre doublée sur Terre.',
      nextCue: '02 RÉGIONS',
      dotTitle: 'Laisser une trace',
    },
    stats: {
      searchRegions: 'Filtrer une région…',
      noRegionsMatch: 'Aucune région correspondante.',
      clearFocus: 'Effacer',
    },
    domains: {
      prevCard: 'Précédent',
      nextCard: 'Suivant',
      copyDomain: 'Copier',
      visitDomain: 'Visiter',
      copyAria: (domain: string) => `Copier ${domain}`,
      visitAria: (domain: string) => `Ouvrir ${domain} dans un nouvel onglet`,
    },
    guestbook: {
      writeButton: 'Écrire une trace',
    },
    share: {
      button: 'Partager',
      ariaLabel: 'Partager Shanse',
      eyebrow: 'PARTAGER',
      title: 'Partager Shanse',
      shareText: 'Shanse (Shanse) — Essais, forum, domaines rares et traces sur le réseau.',
      copyLink: 'Copier le lien',
      copyText: 'Copier le texte',
      nativeShare: 'Partage système',
      wechatHint: 'Scanner avec WeChat pour partager',
      qrLabel: 'QR code pour https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Globe 3D interactif des visiteurs',
      dotMatrixAriaLabel: 'Globe 3D interactif des visiteurs',
      noVisits: 'Aucune visite',
      releaseLock: 'Libérer le verrou',
    },
    chunkError: {
      message: 'Échec du chargement de ce module.',
      retry: 'Réessayer',
    },
    emojiError: 'Impossible de charger les émojis. Veuillez rouvrir.',
    adminTools: {
      pageSettings: 'Paramètres de page',
      changeTheme: 'Changer le thème',
    },
    copyWechat: 'WeChat',
    copied: 'Copié',
    copyFailed: 'Échec de la copie. Copiez manuellement.',
    closeFeedback: 'Fermer',
    langSwitched: 'Langue : Français',
    langAutoSwitched: (nativeName: string) => `Langue : Auto (${nativeName})`,
    footerEmail: 'E-mail',
    statVisitors: 'Visiteurs',
    statCountries: 'Régions',
    statViews: 'Vues',
    countryViewsLoading: 'Synchronisation…',
    countryViewsUnavailable: 'La répartition régionale est temporairement indisponible.',
    countryViewsEmpty: 'Aucune visite régionale enregistrée.',
    countryUnknown: 'Région inconnue',
    themeAuto: 'Système',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    footer: '©26',
  },

  de: {
    description:
      'Shanse (Shanse) — Unabhängige Essays, Forum, seltene Domains und weltweite Spuren.',
    nav: {
      overview: 'Ursprung',
      observatory: 'Regionen',
      collection: 'Archiv',
      guestbook: 'Gästebuch',
      short: {
        overview: 'KERN',
        observatory: 'DATA',
        collection: 'ARCH',
        guestbook: 'BUCH',
      },
      navigationLabel: 'Ansichten',
      backToTop: 'Zum Ursprung',
    },
    languageMenu: {
      title: 'Sprache',
      auto: 'Auto',
      autoBadge: 'AUTO',
      selectAria: 'Sprache wählen',
    },
    hero: {
      specIndex: 'INDEX 01 / 07',
      specMeta: '5 ZEICHEN · 2 BUCHST. · ISO .SS',
      subtitle: 'Eine von sieben Doppelbuchstaben-Länderendungen weltweit.',
      nextCue: '02 REGIONEN',
      dotTitle: 'Spur hinterlassen',
    },
    stats: {
      searchRegions: 'Region filtern…',
      noRegionsMatch: 'Keine passenden Regionen.',
      clearFocus: 'Reset',
    },
    domains: {
      prevCard: 'Zurück',
      nextCard: 'Weiter',
      copyDomain: 'Kopieren',
      visitDomain: 'Öffnen',
      copyAria: (domain: string) => `${domain} kopieren`,
      visitAria: (domain: string) => `${domain} in neuem Tab öffnen`,
    },
    guestbook: {
      writeButton: 'Spur schreiben',
    },
    share: {
      button: 'Teilen',
      ariaLabel: 'Shanse teilen',
      eyebrow: 'TEILEN',
      title: 'Shanse teilen',
      shareText: 'Shanse (Shanse) — Essays, Forum, seltene Domains und globale Spuren.',
      copyLink: 'Link kopieren',
      copyText: 'Text kopieren',
      nativeShare: 'System-Teilen',
      wechatHint: 'Mit WeChat scannen zum Teilen',
      qrLabel: 'QR-Code für https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Interaktiver 3D-Besucherglobus',
      dotMatrixAriaLabel: 'Interaktiver 3D-Besucherglobus',
      noVisits: 'Keine Besuche',
      releaseLock: 'Auswahl aufheben',
    },
    chunkError: {
      message: 'Modul konnte nicht geladen werden.',
      retry: 'Erneut versuchen',
    },
    emojiError: 'Emojis konnten nicht geladen werden. Bitte erneut öffnen.',
    adminTools: {
      pageSettings: 'Seiteneinstellungen',
      changeTheme: 'Design wechseln',
    },
    copyWechat: 'WeChat',
    copied: 'Kopiert',
    copyFailed: 'Kopieren fehlgeschlagen. Bitte manuell kopieren.',
    closeFeedback: 'Schließen',
    langSwitched: 'Sprache: Deutsch',
    langAutoSwitched: (nativeName: string) => `Sprache: Auto (${nativeName})`,
    footerEmail: 'E-Mail',
    statVisitors: 'Besucher',
    statCountries: 'Regionen',
    statViews: 'Aufrufe',
    countryViewsLoading: 'Daten werden synchronisiert…',
    countryViewsUnavailable: 'Regionale Daten sind vorübergehend nicht verfügbar.',
    countryViewsEmpty: 'Noch keine regionalen Besuche erfasst.',
    countryUnknown: 'Unbekannte Region',
    themeAuto: 'System',
    themeLight: 'Hell',
    themeDark: 'Dunkel',
    footer: '©26',
  },

  es: {
    description:
      'Shanse (Shanse) — Ensayos independientes, foro, dominios raros y huellas globales.',
    nav: {
      overview: 'Origen',
      observatory: 'Regiones',
      collection: 'Archivo',
      guestbook: 'Registro',
      short: {
        overview: 'ORIG',
        observatory: 'ZONA',
        collection: 'ARCH',
        guestbook: 'NOTA',
      },
      navigationLabel: 'Vistas espaciales',
      backToTop: 'Volver al origen',
    },
    languageMenu: {
      title: 'Idioma',
      auto: 'Auto',
      autoBadge: 'AUTO',
      selectAria: 'Seleccionar idioma',
    },
    hero: {
      specIndex: 'ÍNDICE 01 / 07',
      specMeta: '5 CAR. · 2 LETRAS · ISO .SS',
      subtitle: 'Uno de los siete dominios de país con letra doble en la Tierra.',
      nextCue: '02 REGIONES',
      dotTitle: 'Dejar una huella',
    },
    stats: {
      searchRegions: 'Filtrar región…',
      noRegionsMatch: 'No hay regiones coincidentes.',
      clearFocus: 'Restablecer',
    },
    domains: {
      prevCard: 'Anterior',
      nextCard: 'Siguiente',
      copyDomain: 'Copiar',
      visitDomain: 'Visitar',
      copyAria: (domain: string) => `Copiar ${domain}`,
      visitAria: (domain: string) => `Abrir ${domain} en una pestaña nueva`,
    },
    guestbook: {
      writeButton: 'Escribir huella',
    },
    share: {
      button: 'Compartir',
      ariaLabel: 'Compartir Shanse',
      eyebrow: 'COMPARTIR',
      title: 'Compartir Shanse',
      shareText: 'Shanse (Shanse) — Ensayos, foro, dominios raros y huellas en la red.',
      copyLink: 'Copiar enlace',
      copyText: 'Copiar texto',
      nativeShare: 'Compartir sistema',
      wechatHint: 'Escanea con WeChat para compartir',
      qrLabel: 'Código QR para https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Globo 3D interactivo de visitantes',
      dotMatrixAriaLabel: 'Globo 3D interactivo de visitantes',
      noVisits: 'Sin visitas',
      releaseLock: 'Quitar selección',
    },
    chunkError: {
      message: 'Error al cargar este módulo.',
      retry: 'Reintentar',
    },
    emojiError: 'No se pudieron cargar los emojis. Vuelve a abrirlo.',
    adminTools: {
      pageSettings: 'Ajustes de página',
      changeTheme: 'Cambiar tema',
    },
    copyWechat: 'WeChat',
    copied: 'Copiado',
    copyFailed: 'Error al copiar. Copia manualmente.',
    closeFeedback: 'Cerrar',
    langSwitched: 'Idioma: Español',
    langAutoSwitched: (nativeName: string) => `Idioma: Auto (${nativeName})`,
    footerEmail: 'Correo',
    statVisitors: 'Visitas',
    statCountries: 'Regiones',
    statViews: 'Vistas',
    countryViewsLoading: 'Sincronizando datos…',
    countryViewsUnavailable: 'El desglose regional no está disponible temporalmente.',
    countryViewsEmpty: 'Aún no hay visitas regionales registradas.',
    countryUnknown: 'Región desconocida',
    themeAuto: 'Sistema',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    footer: '©26',
  },

  pt: {
    description:
      'Shanse (Shanse) — Ensaios independentes, fórum, domínios raros e pegadas globais.',
    nav: {
      overview: 'Origem',
      observatory: 'Regiões',
      collection: 'Acervo',
      guestbook: 'Mural',
      short: {
        overview: 'ORIG',
        observatory: 'ZONA',
        collection: 'ACRV',
        guestbook: 'NOTA',
      },
      navigationLabel: 'Modos espaciais',
      backToTop: 'Voltar à origem',
    },
    languageMenu: {
      title: 'Idioma',
      auto: 'Auto',
      autoBadge: 'AUTO',
      selectAria: 'Selecionar idioma',
    },
    hero: {
      specIndex: 'ÍNDICE 01 / 07',
      specMeta: '5 CAR. · 2 LETRAS · ISO .SS',
      subtitle: 'Uma das sete extensões de país com letra dupla na Terra.',
      nextCue: '02 REGIÕES',
      dotTitle: 'Deixar um rastro',
    },
    stats: {
      searchRegions: 'Filtrar região…',
      noRegionsMatch: 'Nenhuma região encontrada.',
      clearFocus: 'Limpar',
    },
    domains: {
      prevCard: 'Anterior',
      nextCard: 'Próximo',
      copyDomain: 'Copiar',
      visitDomain: 'Visitar',
      copyAria: (domain: string) => `Copiar ${domain}`,
      visitAria: (domain: string) => `Abrir ${domain} em nova aba`,
    },
    guestbook: {
      writeButton: 'Deixar recado',
    },
    share: {
      button: 'Compartilhar',
      ariaLabel: 'Compartilhar Shanse',
      eyebrow: 'COMPARTILHAR',
      title: 'Compartilhar Shanse',
      shareText: 'Shanse (Shanse) — Ensaios, fórum, domínios raros e pegadas pela rede.',
      copyLink: 'Copiar link',
      copyText: 'Copiar texto',
      nativeShare: 'Compartilhar',
      wechatHint: 'Escaneie com o WeChat para compartilhar',
      qrLabel: 'QR code para https://example.com/',
      weibo: 'Weibo',
    },
    globe: {
      ariaLabel: 'Globo 3D interativo de visitantes',
      dotMatrixAriaLabel: 'Globo 3D interativo de visitantes',
      noVisits: 'Sem visitas',
      releaseLock: 'Liberar foco',
    },
    chunkError: {
      message: 'Falha ao carregar este módulo.',
      retry: 'Tentar novamente',
    },
    emojiError: 'Não foi possível carregar os emojis. Reabra o seletor.',
    adminTools: {
      pageSettings: 'Configurações da página',
      changeTheme: 'Alternar tema',
    },
    copyWechat: 'WeChat',
    copied: 'Copiado',
    copyFailed: 'Falha ao copiar. Copie manualmente.',
    closeFeedback: 'Fechar',
    langSwitched: 'Idioma: Português',
    langAutoSwitched: (nativeName: string) => `Idioma: Auto (${nativeName})`,
    footerEmail: 'E-mail',
    statVisitors: 'Visitantes',
    statCountries: 'Regiões',
    statViews: 'Visual.',
    countryViewsLoading: 'Sincronizando dados…',
    countryViewsUnavailable: 'O detalhamento regional está temporariamente indisponível.',
    countryViewsEmpty: 'Nenhuma visita regional registrada ainda.',
    countryUnknown: 'Região desconhecida',
    themeAuto: 'Sistema',
    themeLight: 'Claro',
    themeDark: 'Escuro',
    footer: '©26',
  },
}
