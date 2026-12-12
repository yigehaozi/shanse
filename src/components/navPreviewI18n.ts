import type { Language } from '../utils/languages'

export interface NavPreviewCopy {
  eyebrows: {
    blog: string
    circles: string
    shanshi: string
    arcade: string
    notes: string
    archive: string
    links: string
    guestbook: string
    domains: string
    observatory: string
    page: string
    custom: string
  }
  descs: {
    blog: string
    circles: string
    shanshi: string
    arcade: string
    notes: string
    archive: string
    links: string
    guestbook: string
    domains: string
    observatory: string
    page: string
    custom: string
  }
  units: {
    posts: (n: number) => string
    circles: (n: number) => string
    threads: (n: number) => string
    notes: (n: number) => string
    links: (n: number) => string
    rss: (n: number) => string
    messages: (n: number) => string
    domains: (n: number) => string
    inquire: (n: number) => string
    items: (n: number) => string
    medals: (n: number) => string
    rules: (n: number) => string
    games: (n: number) => string
    plays: (n: number) => string
    minRead: (n: number) => string
    replies: (n: number) => string
    chapters: (n: number) => string
    pageviews: string
    visitors: string
    regions: string
  }
  sections: {
    latestPosts: string
    categories: string
    hotThreads: string
    activeCircles: string
    marketHalls: string
    featuredGoods: string
    arcadeGames: string
    recentWins: string
    latestNotes: string
    yearlyIndex: string
    featuredSeries: string
    featuredLinks: string
    recentSignatures: string
    vaultShowcase: string
    topRegions: string
    updatedAt: string
    externalDest: string
  }
  marketHalls: {
    shop: string
    medals: string
    uids: string
    bag: string
    uidSub: string
    bagSub: string
  }
  shopCats: {
    consumable: string
    frame: string
    privilege: string
  }
  arcadeMeta: {
    pity: (n: number) => string
    maxMult: (v: number) => string
    topReward: (v: number, sym: string) => string
    peakLabel: string
    fairTag: string
    playNow: string
  }
  actions: {
    openSection: (label: string) => string
    allSeries: string
    openBag: string
    openMarket: string
    openExternal: string
    empty: string
  }
  domainTier: {
    active: string
    vault: string
    inquire: string
  }
  liveBadge: string
  digitalAssetFallback: string
}

const EN: NavPreviewCopy = {
  eyebrows: {
    blog: 'INDEX // ARTICLES',
    circles: 'COMMUNITY // FORUM',
    shanshi: 'ECONOMY // MARKET',
    arcade: 'ECONOMY // ARCADE',
    notes: 'STREAM // PULSE',
    archive: 'LEDGER // ARCHIVE',
    links: 'DIRECTORY // NEIGHBORS',
    guestbook: 'LEDGER // GUESTBOOK',
    domains: 'VAULT // DOMAINS',
    observatory: 'TELEMETRY // OBSERVATORY',
    page: 'DOSSIER // PAGE',
    custom: 'LINK // EXTERNAL',
  },
  descs: {
    blog: 'Long-form essays, architecture notes & engineering logs',
    circles: 'Topic-focused spaces, threads & member discussions',
    shanshi: 'Utility passes, avatar frames, collectible medals & vanity UIDs',
    arcade: 'Six server-verified Shanshi mini-games with live fair odds',
    notes: 'Short-form dispatches, build logs & quick thoughts',
    archive: 'Chronological article ledger & curated series',
    links: 'Curated independent blogs & RSS blogroll',
    guestbook: 'Signed visitor notes & community wall',
    domains: 'Minimalist domain collection & availability ledger',
    observatory: 'Real-time global traffic telemetry & 3D globe',
    page: 'Standalone editorial page & site profile',
    custom: 'External link destination',
  },
  units: {
    posts: (n) => `${n} posts`,
    circles: (n) => `${n} boards`,
    threads: (n) => `${n} topics`,
    notes: (n) => `${n} pulses`,
    links: (n) => `${n} sites`,
    rss: (n) => `${n} RSS`,
    messages: (n) => `${n} notes`,
    domains: (n) => `${n} domains`,
    inquire: (n) => `${n} open`,
    items: (n) => `${n} items`,
    medals: (n) => `${n} medals`,
    rules: (n) => `${n} tiers`,
    games: (n) => `${n} live games`,
    plays: (n) => `${n} plays`,
    minRead: (n) => `${n}m`,
    replies: (n) => `${n} rep`,
    chapters: (n) => `${n} ch`,
    pageviews: 'PAGEVIEWS',
    visitors: 'VISITORS',
    regions: 'REGIONS',
  },
  sections: {
    latestPosts: 'LATEST ARTICLES',
    categories: 'CATEGORIES',
    hotThreads: 'ACTIVE TOPICS',
    activeCircles: 'PUBLIC BOARDS',
    marketHalls: 'MARKET HALLS',
    featuredGoods: 'FEATURED GOODS',
    arcadeGames: 'PLAY NOW',
    recentWins: 'RECENT WINS',
    latestNotes: 'RECENT PULSES',
    yearlyIndex: 'BY YEAR',
    featuredSeries: 'SERIES',
    featuredLinks: 'FEATURED NEIGHBORS',
    recentSignatures: 'RECENT SIGNATURES',
    vaultShowcase: 'COLLECTION PREVIEW',
    topRegions: 'TOP REGIONS',
    updatedAt: 'UPDATED',
    externalDest: 'DESTINATION',
  },
  marketHalls: {
    shop: 'Prop Shop',
    medals: 'Medal Hall',
    uids: 'Vanity UID',
    bag: 'My Satchel',
    uidSub: 'Custom & Curated',
    bagSub: 'Passes · Frames · Seal',
  },
  shopCats: {
    consumable: 'PROP',
    frame: 'FRAME',
    privilege: 'PERK',
  },
  arcadeMeta: {
    pity: (n) => `Pity ${n}`,
    maxMult: (v) => `Max ${v}×`,
    topReward: (v, sym) => `Up to +${v} ${sym}`,
    peakLabel: 'TOP PAYOUT',
    fairTag: 'Server-Verified Odds',
    playNow: 'Play Now',
  },
  actions: {
    openSection: (label) => `Open ${label}`,
    allSeries: 'All Series',
    openBag: 'My Satchel',
    openMarket: 'Market',
    openExternal: 'Visit Link',
    empty: 'No public entries yet.',
  },
  domainTier: {
    active: 'ACTIVE',
    vault: 'VAULT',
    inquire: 'INQUIRE',
  },
  liveBadge: 'LIVE',
  digitalAssetFallback: 'DIGITAL ASSET',
}

const ZH: NavPreviewCopy = {
  eyebrows: {
    blog: '出版索引',
    circles: '社区论坛',
    shanshi: '山石市集',
    arcade: '山石游艺',
    notes: '脉冲短记',
    archive: '归档总览',
    links: '邻里友链',
    guestbook: '访客留言',
    domains: '域名藏品',
    observatory: '全球观测站',
    page: '独立页面',
    custom: '外部站点',
  },
  descs: {
    blog: '长文深度笔记、工程架构拆解与设计复盘',
    circles: '按主题沉淀的社区讨论、问答与成员共创',
    shanshi: '道具券、工业头像标框、典藏勋章与靓号阁',
    arcade: '6 款全服务端验真的山石实时游艺与透明奖池',
    notes: '高频研发碎片、即时想法与轻量日志流',
    archive: '按年份编排的文章时间轴与专栏系列目录',
    links: '精选独立博客名录与友链 RSS 订阅聚合',
    guestbook: '访客签名墙、即时交流与历史足迹',
    domains: '极简数字域名收藏名录与公开询价清单',
    observatory: '实时全站流量统计与 3D 全球访问地球仪',
    page: '站点独立说明页与站长档案',
    custom: '外部链接导航目的地',
  },
  units: {
    posts: (n) => `${n} 篇`,
    circles: (n) => `${n} 个板块`,
    threads: (n) => `${n} 主题`,
    notes: (n) => `${n} 条脉冲`,
    links: (n) => `${n} 个友链`,
    rss: (n) => `${n} 个 RSS`,
    messages: (n) => `${n} 条留言`,
    domains: (n) => `${n} 枚藏品`,
    inquire: (n) => `${n} 枚可询`,
    items: (n) => `${n} 件商品`,
    medals: (n) => `${n} 枚勋章`,
    rules: (n) => `${n} 类靓号`,
    games: (n) => `${n} 款实时游艺`,
    plays: (n) => `累计 ${n} 局`,
    minRead: (n) => `${n} 分钟`,
    replies: (n) => `${n} 回复`,
    chapters: (n) => `${n} 章`,
    pageviews: '累计浏览',
    visitors: '独立访客',
    regions: '覆盖地区',
  },
  sections: {
    latestPosts: '最新文章',
    categories: '热门分类',
    hotThreads: '活跃话题',
    activeCircles: '公开板块',
    marketHalls: '市集分区',
    featuredGoods: '热门精选',
    arcadeGames: '即刻开局',
    recentWins: '近期捷报',
    latestNotes: '最新动态',
    yearlyIndex: '年度分布',
    featuredSeries: '专栏合集',
    featuredLinks: '精选邻里',
    recentSignatures: '最新留言',
    vaultShowcase: '藏品速览',
    topRegions: '访客来源 TOP 3',
    updatedAt: '最近更新',
    externalDest: '目标地址',
  },
  marketHalls: {
    shop: '道具工坊',
    medals: '勋章馆',
    uids: '靓号阁',
    bag: '我的行囊',
    uidSub: '自选 · 规则号段',
    bagSub: '道具 · 标框 · 方印',
  },
  shopCats: {
    consumable: '道具',
    frame: '标框',
    privilege: '权益',
  },
  arcadeMeta: {
    pity: (n) => `${n} 抽保底`,
    maxMult: (v) => `最高 ${v}×`,
    topReward: (v, sym) => `最高 +${v} ${sym}`,
    peakLabel: '最高倍率',
    fairTag: '全服务端验真 · 透明奖池',
    playNow: '立即开局',
  },
  actions: {
    openSection: (label) => `进入${label}`,
    allSeries: '全部专栏',
    openBag: '我的行囊',
    openMarket: '山石市集',
    openExternal: '访问外链',
    empty: '暂无公开内容',
  },
  domainTier: {
    active: '在用',
    vault: '典藏',
    inquire: '可询价',
  },
  liveBadge: '实时',
  digitalAssetFallback: '数字藏品',
}

const ZH_TW: NavPreviewCopy = {
  ...ZH,
  eyebrows: {
    blog: '出版索引',
    circles: '社群論壇',
    shanshi: '山石市集',
    arcade: '山石遊藝',
    notes: '脈衝短記',
    archive: '歸檔總覽',
    links: '鄰里友鏈',
    guestbook: '訪客留言',
    domains: '網域藏品',
    observatory: '全球觀測站',
    page: '獨立頁面',
    custom: '外部站點',
  },
  descs: {
    blog: '長文深度筆記、工程架構拆解與設計復盤',
    circles: '按主題沉澱的社群討論、問答與成員共創',
    shanshi: '道具券、工業頭像標框、典藏勳章與靚號閣',
    arcade: '6 款全伺服器驗真的山石即時遊藝與透明獎池',
    notes: '高頻研發碎片、即時想法與輕量日誌流',
    archive: '按年份編排的文章時間軸與專欄系列目錄',
    links: '精選獨立部落格名錄與友鏈 RSS 訂閱聚合',
    guestbook: '訪客簽名牆、即時交流與歷史足跡',
    domains: '極簡數位網域收藏名錄與公開詢價清單',
    observatory: '即時全站流量統計與 3D 全球訪問地球儀',
    page: '站點獨立說明頁與站長檔案',
    custom: '外部連結導覽目的地',
  },
  units: {
    ...ZH.units,
    circles: (n) => `${n} 個板塊`,
    notes: (n) => `${n} 則脈衝`,
    links: (n) => `${n} 個友鏈`,
    messages: (n) => `${n} 則留言`,
    domains: (n) => `${n} 枚藏品`,
    inquire: (n) => `${n} 枚可詢`,
    items: (n) => `${n} 件商品`,
    medals: (n) => `${n} 枚勳章`,
    rules: (n) => `${n} 類靚號`,
    games: (n) => `${n} 款即時遊藝`,
    plays: (n) => `累計 ${n} 局`,
    replies: (n) => `${n} 回覆`,
    pageviews: '累計瀏覽',
    visitors: '獨立訪客',
    regions: '覆蓋地區',
  },
  sections: {
    latestPosts: '最新文章',
    categories: '熱門分類',
    hotThreads: '活躍話題',
    activeCircles: '公開板塊',
    marketHalls: '市集分區',
    featuredGoods: '熱門精選',
    arcadeGames: '即刻開局',
    recentWins: '近期捷報',
    latestNotes: '最新動態',
    yearlyIndex: '年度分佈',
    featuredSeries: '專欄合集',
    featuredLinks: '精選鄰里',
    recentSignatures: '最新留言',
    vaultShowcase: '藏品速覽',
    topRegions: '訪客來源 TOP 3',
    updatedAt: '最近更新',
    externalDest: '目標網址',
  },
  marketHalls: {
    shop: '道具工坊',
    medals: '勳章館',
    uids: '靚號閣',
    bag: '我的行囊',
    uidSub: '自選 · 規則號段',
    bagSub: '道具 · 標框 · 方印',
  },
  shopCats: {
    consumable: '道具',
    frame: '標框',
    privilege: '權益',
  },
  arcadeMeta: {
    pity: (n) => `${n} 抽保底`,
    maxMult: (v) => `最高 ${v}×`,
    topReward: (v, sym) => `最高 +${v} ${sym}`,
    peakLabel: '最高倍率',
    fairTag: '全伺服器驗真 · 透明獎池',
    playNow: '立即開局',
  },
  actions: {
    openSection: (label) => `進入${label}`,
    allSeries: '全部專欄',
    openBag: '我的行囊',
    openMarket: '山石市集',
    openExternal: '前往外鏈',
    empty: '暫無公開內容',
  },
  domainTier: {
    active: '在用',
    vault: '典藏',
    inquire: '可詢價',
  },
  liveBadge: '即時',
  digitalAssetFallback: '數位藏品',
}

const JA: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: '記事一覧',
    circles: 'フォーラム',
    shanshi: '山石マーケット',
    arcade: '山石アーケード',
    notes: 'パルス短文',
    archive: 'アーカイブ',
    links: 'リンク集',
    guestbook: 'ゲストブック',
    domains: 'ドメイン蔵書',
    observatory: 'グローバル観測所',
    page: '固定ページ',
    custom: '外部リンク',
  },
  descs: {
    blog: '長文記事・設計ノート・開発記録',
    circles: 'トピック別のコミュニティ議論と Q&A',
    shanshi: '実用アイテム券・アイコン枠・限定勲章・特別 UID',
    arcade: 'サーバー検証済みの 6 種のリアルタイム山石ミニゲーム',
    notes: '日々の開発ログ・短いメモ',
    archive: '年別アーカイブと連載シリーズ',
    links: '厳選した個人ブログと RSS リンク集',
    guestbook: '訪問者の署名ウォールとメッセージ',
    domains: 'ドメインコレクションと在庫一覧',
    observatory: 'リアルタイムアクセス統計と 3D 地球儀',
    page: '固定ページ・プロフィール',
    custom: '外部リンク',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} 点`,
    medals: (n) => `${n} 種`,
    rules: (n) => `${n} 区分`,
    games: (n) => `${n} 種のゲーム`,
    plays: (n) => `累計 ${n} 戦`,
    pageviews: '総閲覧数',
    visitors: '訪問者数',
    regions: 'アクセス地域',
  },
  sections: {
    latestPosts: '最新記事',
    categories: 'カテゴリ',
    hotThreads: '注目トピック',
    activeCircles: '公開ボード',
    marketHalls: 'マーケット区画',
    featuredGoods: '注目アイテム',
    arcadeGames: '今すぐプレイ',
    recentWins: '最近のハイライト',
    latestNotes: '最新パルス',
    yearlyIndex: '年別',
    featuredSeries: '連載',
    featuredLinks: '注目リンク',
    recentSignatures: '最近の署名',
    vaultShowcase: 'コレクション',
    topRegions: '上位地域',
    updatedAt: '更新日時',
    externalDest: '移動先',
  },
  marketHalls: {
    shop: 'アイテム工房',
    medals: '勲章館',
    uids: '特別 UID 閣',
    bag: 'マイバッグ',
    uidSub: '指定・厳選番号',
    bagSub: '券・枠・印章',
  },
  shopCats: {
    consumable: '道具',
    frame: '枠',
    privilege: '特典',
  },
  arcadeMeta: {
    pity: (n) => `${n}回天井`,
    maxMult: (v) => `最大 ${v}×`,
    topReward: (v, sym) => `最大 +${v} ${sym}`,
    peakLabel: '最大倍率',
    fairTag: 'サーバー検証済・公開確率',
    playNow: '今すぐ開始',
  },
  actions: {
    openSection: (label) => `${label}を開く`,
    allSeries: '全シリーズ',
    openBag: 'マイバッグ',
    openMarket: 'マーケット',
    openExternal: 'リンクを開く',
    empty: '公開アイテムはまだありません。',
  },
  domainTier: {
    active: '運用中',
    vault: '所蔵',
    inquire: '相談可',
  },
  liveBadge: 'リアルタイム',
  digitalAssetFallback: 'デジタル資産',
}

const KO: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: '아티클 목록',
    circles: '커뮤니티 포럼',
    shanshi: '산석 마켓',
    arcade: '산석 아케이드',
    notes: '펄스 노트',
    archive: '아카이브',
    links: '이웃 링크',
    guestbook: '방명록',
    domains: '도메인 컬렉션',
    observatory: '글로벌 관측소',
    page: '독립 페이지',
    custom: '외부 링크',
  },
  descs: {
    blog: '심층 아티클, 아키텍처 노트 및 개발 기록',
    circles: '주제별 커뮤니티 토론과 Q&A',
    shanshi: '실용 아이템권, 프로필 프레임, 훈장 및 희소 UID',
    arcade: '서버 검증 기반 실시간 산석 미니게임 6종',
    notes: '짧은 개발 메모와 실시간 로그',
    archive: '연도별 아카이브 및 시리즈 모음',
    links: '엄선된 독립 블로그 및 RSS 링크',
    guestbook: '방문자 방명록과 커뮤니티 기록',
    domains: '도메인 컬렉션 및 문의 목록',
    observatory: '실시간 글로벌 트래픽과 3D 지구본',
    page: '독립 페이지 및 소개',
    custom: '외부 링크',
  },
  units: {
    ...EN.units,
    items: (n) => `${n}개 상품`,
    medals: (n) => `${n}개 훈장`,
    rules: (n) => `${n}개 등급`,
    games: (n) => `게임 ${n}종`,
    plays: (n) => `누적 ${n}판`,
    pageviews: '조회수',
    visitors: '방문자',
    regions: '지역',
  },
  sections: {
    latestPosts: '최신 글',
    categories: '카테고리',
    hotThreads: '인기 주제',
    activeCircles: '공개 게시판',
    marketHalls: '마켓 구역',
    featuredGoods: '추천 상품',
    arcadeGames: '바로 시작',
    recentWins: '최근 우승 기록',
    latestNotes: '최근 펄스',
    yearlyIndex: '연도별',
    featuredSeries: '시리즈',
    featuredLinks: '추천 이웃',
    recentSignatures: '최근 서명',
    vaultShowcase: '컬렉션 미리보기',
    topRegions: '상위 지역',
    updatedAt: '업데이트',
    externalDest: '대상 주소',
  },
  marketHalls: {
    shop: '아이템 공방',
    medals: '훈장관',
    uids: 'UID 명품관',
    bag: '내 가방',
    uidSub: '맞춤 · 엄선 번호',
    bagSub: '아이템 · 프레임 · 인장',
  },
  shopCats: {
    consumable: '도구',
    frame: '프레임',
    privilege: '혜택',
  },
  arcadeMeta: {
    pity: (n) => `${n}회 천장`,
    maxMult: (v) => `최대 ${v}×`,
    topReward: (v, sym) => `최대 +${v} ${sym}`,
    peakLabel: '최대 배율',
    fairTag: '서버 검증 · 투명 확률',
    playNow: '바로 시작',
  },
  actions: {
    openSection: (label) => `${label} 보기`,
    allSeries: '전체 시리즈',
    openBag: '내 가방',
    openMarket: '산석 마켓',
    openExternal: '링크 열기',
    empty: '공개 항목이 아직 없습니다.',
  },
  domainTier: {
    active: '운영 중',
    vault: '소장',
    inquire: '문의 가능',
  },
  liveBadge: '실시간',
  digitalAssetFallback: '디지털 자산',
}

const RU: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: 'СТАТЬИ',
    circles: 'ФОРУМ',
    shanshi: 'МАРКЕТ',
    arcade: 'АРКАДА',
    notes: 'ПУЛЬС',
    archive: 'АРХИВ',
    links: 'ССЫЛКИ',
    guestbook: 'ГОСТЕВАЯ',
    domains: 'ДОМЕНЫ',
    observatory: 'ОБСЕРВАТОРИЯ',
    page: 'СТРАНИЦА',
    custom: 'ВНЕШНЯЯ ССЫЛКА',
  },
  descs: {
    ...EN.descs,
    shanshi: 'Купоны, рамки аватаров, медали и редкие UID',
    arcade: '6 серверных мини-игр Shanshi с прозрачными шансами',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} товаров`,
    medals: (n) => `${n} медалей`,
    rules: (n) => `${n} правил`,
    games: (n) => `${n} игр`,
    plays: (n) => `${n} партий`,
  },
  sections: {
    ...EN.sections,
    marketHalls: 'РАЗДЕЛЫ МАРКЕТА',
    featuredGoods: 'ПОПУЛЯРНОЕ',
    arcadeGames: 'ИГРАТЬ СЕЙЧАС',
    recentWins: 'НЕДАВНИЕ ПОБЕДЫ',
  },
  marketHalls: {
    shop: 'Лавка',
    medals: 'Медали',
    uids: 'Редкие UID',
    bag: 'Рюкзак',
    uidSub: 'Подбор · Серии',
    bagSub: 'Купоны · Рамки · Печать',
  },
  shopCats: {
    consumable: 'КУПОН',
    frame: 'РАМКА',
    privilege: 'БОНУС',
  },
  arcadeMeta: {
    pity: (n) => `Гарант ${n}`,
    maxMult: (v) => `До ${v}×`,
    topReward: (v, sym) => `До +${v} ${sym}`,
    peakLabel: 'МАКС. МНОЖ.',
    fairTag: 'Честные серверные шансы',
    playNow: 'Играть',
  },
  actions: {
    openSection: (label) => `Открыть ${label}`,
    allSeries: 'Все серии',
    openBag: 'Рюкзак',
    openMarket: 'Маркет',
    openExternal: 'Перейти',
    empty: 'Пока нет публичных записей.',
  },
  liveBadge: 'ОНЛАЙН',
  digitalAssetFallback: 'ЦИФРОВОЙ АКТИВ',
}

const FR: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: 'ARTICLES',
    circles: 'FORUM',
    shanshi: 'MARCHÉ',
    arcade: 'ARCADE',
    notes: 'NOTES PULSE',
    archive: 'ARCHIVES',
    links: 'LIENS',
    guestbook: 'LIVRE D’OR',
    domains: 'DOMAINES',
    observatory: 'OBSERVATOIRE',
    page: 'PAGE',
    custom: 'LIEN EXTERNE',
  },
  descs: {
    ...EN.descs,
    shanshi: 'Pass utilitaires, cadres d’avatar, médailles et UID rares',
    arcade: '6 mini-jeux Shanshi vérifiés côté serveur en temps réel',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} articles`,
    medals: (n) => `${n} médailles`,
    rules: (n) => `${n} gammes`,
    games: (n) => `${n} jeux`,
    plays: (n) => `${n} parties`,
  },
  sections: {
    ...EN.sections,
    marketHalls: 'HALLES DU MARCHÉ',
    featuredGoods: 'SÉLECTION',
    arcadeGames: 'JOUER',
    recentWins: 'GAINS RÉCENTS',
  },
  marketHalls: {
    shop: 'Boutique',
    medals: 'Médailles',
    uids: 'UID Rares',
    bag: 'Mon Sac',
    uidSub: 'Sur-mesure · Sélection',
    bagSub: 'Pass · Cadres · Sceau',
  },
  shopCats: {
    consumable: 'OBJET',
    frame: 'CADRE',
    privilege: 'ATOUT',
  },
  arcadeMeta: {
    pity: (n) => `Garanti ${n}`,
    maxMult: (v) => `Max ${v}×`,
    topReward: (v, sym) => `Jusqu'à +${v} ${sym}`,
    peakLabel: 'MULT. MAX',
    fairTag: 'Cotes vérifiées serveur',
    playNow: 'Jouer',
  },
  actions: {
    openSection: (label) => `Ouvrir ${label}`,
    allSeries: 'Toutes les séries',
    openBag: 'Mon Sac',
    openMarket: 'Marché',
    openExternal: 'Ouvrir le lien',
    empty: 'Aucune entrée publique.',
  },
  liveBadge: 'EN DIRECT',
  digitalAssetFallback: 'ACTIF NUMÉRIQUE',
}

const DE: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: 'ARTIKEL',
    circles: 'FORUM',
    shanshi: 'MARKT',
    arcade: 'ARCADE',
    notes: 'PULSE-NOTIZEN',
    archive: 'ARCHIV',
    links: 'LINKS',
    guestbook: 'GÄSTEBUCH',
    domains: 'DOMAINS',
    observatory: 'OBSERVATORIUM',
    page: 'SEITE',
    custom: 'EXTERNER LINK',
  },
  descs: {
    ...EN.descs,
    shanshi: 'Nutz-Pässe, Avatar-Rahmen, Medaillen & seltene UIDs',
    arcade: '6 servergeprüfte Shanshi-Minispiele mit fairen Quoten',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} Artikel`,
    medals: (n) => `${n} Medaillen`,
    rules: (n) => `${n} Klassen`,
    games: (n) => `${n} Spiele`,
    plays: (n) => `${n} Runden`,
  },
  sections: {
    ...EN.sections,
    marketHalls: 'MARKTBEREICHE',
    featuredGoods: 'HIGHLIGHTS',
    arcadeGames: 'DIREKT SPIELEN',
    recentWins: 'LETZTE GEWINNE',
  },
  marketHalls: {
    shop: 'Shop',
    medals: 'Medaillen',
    uids: 'UID-Galerie',
    bag: 'Inventar',
    uidSub: 'Wunsch- & Kuratierte UIDs',
    bagSub: 'Pässe · Rahmen · Siegel',
  },
  shopCats: {
    consumable: 'ITEM',
    frame: 'RAHMEN',
    privilege: 'VORTEIL',
  },
  arcadeMeta: {
    pity: (n) => `Garantie ${n}`,
    maxMult: (v) => `Bis ${v}×`,
    topReward: (v, sym) => `Bis +${v} ${sym}`,
    peakLabel: 'MAX. FAKTOR',
    fairTag: 'Servergeprüfte Quoten',
    playNow: 'Loslegen',
  },
  actions: {
    openSection: (label) => `${label} öffnen`,
    allSeries: 'Alle Serien',
    openBag: 'Inventar',
    openMarket: 'Markt',
    openExternal: 'Link öffnen',
    empty: 'Noch keine öffentlichen Einträge.',
  },
  liveBadge: 'LIVE',
  digitalAssetFallback: 'DIGITALES ASSET',
}

const ES: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: 'ARTÍCULOS',
    circles: 'FORO',
    shanshi: 'MERCADO',
    arcade: 'ARCADE',
    notes: 'PULSO',
    archive: 'ARCHIVO',
    links: 'ENLACES',
    guestbook: 'VISITAS',
    domains: 'DOMINIOS',
    observatory: 'OBSERVATORIO',
    page: 'PÁGINA',
    custom: 'ENLACE EXTERNO',
  },
  descs: {
    ...EN.descs,
    shanshi: 'Pases útiles, marcos de avatar, medallas y UIDs raros',
    arcade: '6 minijuegos Shanshi verificados en servidor en vivo',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} artículos`,
    medals: (n) => `${n} medallas`,
    rules: (n) => `${n} rangos`,
    games: (n) => `${n} juegos`,
    plays: (n) => `${n} partidas`,
  },
  sections: {
    ...EN.sections,
    marketHalls: 'SECCIONES',
    featuredGoods: 'DESTACADOS',
    arcadeGames: 'JUGAR AHORA',
    recentWins: 'VICTORIAS RECIENTES',
  },
  marketHalls: {
    shop: 'Tienda',
    medals: 'Medallas',
    uids: 'Galería UID',
    bag: 'Mi Bolsa',
    uidSub: 'Propios · Curados',
    bagSub: 'Pases · Marcos · Sello',
  },
  shopCats: {
    consumable: 'OBJETO',
    frame: 'MARCO',
    privilege: 'VENTAJA',
  },
  arcadeMeta: {
    pity: (n) => `Seguro ${n}`,
    maxMult: (v) => `Máx. ${v}×`,
    topReward: (v, sym) => `Hasta +${v} ${sym}`,
    peakLabel: 'MÁX. MULT.',
    fairTag: 'Cuotas verificadas',
    playNow: 'Jugar ya',
  },
  actions: {
    openSection: (label) => `Abrir ${label}`,
    allSeries: 'Todas las series',
    openBag: 'Mi Bolsa',
    openMarket: 'Mercado',
    openExternal: 'Visitar enlace',
    empty: 'Aún no hay entradas públicas.',
  },
  liveBadge: 'EN VIVO',
  digitalAssetFallback: 'ACTIVO DIGITAL',
}

const PT: NavPreviewCopy = {
  ...EN,
  eyebrows: {
    blog: 'ARTIGOS',
    circles: 'FÓRUM',
    shanshi: 'MERCADO',
    arcade: 'ARCADE',
    notes: 'PULSO',
    archive: 'ARQUIVO',
    links: 'LINKS',
    guestbook: 'MURAL',
    domains: 'DOMÍNIOS',
    observatory: 'OBSERVATÓRIO',
    page: 'PÁGINA',
    custom: 'LINK EXTERNO',
  },
  descs: {
    ...EN.descs,
    shanshi: 'Passes úteis, molduras de avatar, medalhas e UIDs raros',
    arcade: '6 minijogos Shanshi validados no servidor em tempo real',
  },
  units: {
    ...EN.units,
    items: (n) => `${n} itens`,
    medals: (n) => `${n} medalhas`,
    rules: (n) => `${n} faixas`,
    games: (n) => `${n} jogos`,
    plays: (n) => `${n} partidas`,
  },
  sections: {
    ...EN.sections,
    marketHalls: 'ALAS DO MERCADO',
    featuredGoods: 'DESTAQUES',
    arcadeGames: 'JOGAR AGORA',
    recentWins: 'VITÓRIAS RECENTES',
  },
  marketHalls: {
    shop: 'Loja',
    medals: 'Medalhas',
    uids: 'Galeria UID',
    bag: 'Minha Bolsa',
    uidSub: 'Personalizado · Curado',
    bagSub: 'Passes · Molduras · Selo',
  },
  shopCats: {
    consumable: 'ITEM',
    frame: 'MOLDURA',
    privilege: 'BENEFÍCIO',
  },
  arcadeMeta: {
    pity: (n) => `Garantia ${n}`,
    maxMult: (v) => `Máx. ${v}×`,
    topReward: (v, sym) => `Até +${v} ${sym}`,
    peakLabel: 'MULT. MÁX.',
    fairTag: 'Chances verificadas',
    playNow: 'Jogar agora',
  },
  actions: {
    openSection: (label) => `Abrir ${label}`,
    allSeries: 'Todas as séries',
    openBag: 'Minha Bolsa',
    openMarket: 'Mercado',
    openExternal: 'Abrir link',
    empty: 'Ainda não há entradas públicas.',
  },
  liveBadge: 'AO VIVO',
  digitalAssetFallback: 'ATIVO DIGITAL',
}

export const NAV_PREVIEW_I18N: Record<Language, NavPreviewCopy> = {
  en: EN,
  zh: ZH,
  'zh-TW': ZH_TW,
  ja: JA,
  ko: KO,
  ru: RU,
  fr: FR,
  de: DE,
  es: ES,
  pt: PT,
}
