/**
 * Single source of truth for server-side legal policy versioning, canonical routes,
 * legacy redirects, and 10-language SSR SEO/JSON-LD metadata.
 *
 * IMPORTANT: Keep `LEGAL_POLICY_VERSION`, `LEGAL_EFFECTIVE_DATE`, and `LEGAL_UPDATED_DATE`
 * strictly synchronized with `src/legal/legalTypes.ts` (verified by `server/legal.test.mjs`).
 */

export const LEGAL_POLICY_VERSION = '2026.11.30.3';
export const LEGAL_EFFECTIVE_DATE = '2026-11-28';
export const LEGAL_UPDATED_DATE = '2026-11-30';

export const LEGAL_SLUGS = ['terms', 'privacy', 'rules'];

export const LEGAL_LEGACY_ALIASES = {
  '/pages/terms': '/terms',
  '/pages/privacy': '/privacy',
  '/pages/rules': '/rules',
  '/legal': '/terms',
};

export function resolveLegalSlug(cleanPath) {
  if (cleanPath === '/terms') return 'terms';
  if (cleanPath === '/privacy') return 'privacy';
  if (cleanPath === '/rules') return 'rules';
  return null;
}

const LEGAL_SEO = {
  zh: {
    terms: {
      title: '服务条款',
      desc: '{siteName}（{siteHost}）服务条款：账号与数字 UID 规范、用户内容许可与版权通知、开放社区论坛、山石虚拟经济声明、游艺娱乐公平与非赌博声明及责任边界。',
      summary:
        '本条款适用于 {siteName}（{siteHost}）全站账号注册、文章与评论、开放社区论坛、山石市集、山石游艺与相关数字服务。山石（SS）、30 级境界、勋章、标框与靓号 UID 仅属社区虚拟互动权益，不具备法定货币价值且不可兑现。',
    },
    privacy: {
      title: '隐私政策',
      desc: '{siteName}（{siteHost}）隐私政策：数据最小化原则、账号安全加密、真实 Cookie 与本地存储明细表、自建无 Cookie 统计退出控制、数据保留期限与用户隐私权利。',
      summary:
        '{siteName}（{siteHost}）坚持数据最小化原则，不出售个人数据，不接入第三方广告追踪网络。本文详列全站真实 Cookie、localStorage/sessionStorage 键名、安全加密方式、保留期限、注销清理范围与自助管理入口。',
    },
    rules: {
      title: '社区规则与治理手册',
      desc: '{siteName}（{siteHost}）社区规则全书：账号与邀请连带责任、六类结构化话题与频控表、签到与山石获取规则、30 级成长境界、市集与 6 款游艺参数、图片上传与四级阶梯处置。',
      summary:
        '{siteName}（{siteHost}）倡导秩序、克制与真诚交流。本文全面公开注册与邀请机制、发帖礼仪与频控上限、山石收支与 30 级境界阶梯、市集与 6 款游艺公平规则、十条禁止红线及四级阶梯治理申诉流程。',
    },
  },
  'zh-TW': {
    terms: {
      title: '服務條款',
      desc: '{siteName}（{siteHost}）服務條款：帳號與數字 UID 規範、用戶內容授權與版權通知、開放社群論壇、山石虛擬經濟聲明、遊藝娛樂公平與非賭博聲明及責任邊界。',
      summary:
        '本條款適用於 {siteName}（{siteHost}）全站帳號註冊、文章與評論、開放社群論壇、山石市集、山石遊藝與相關數位服務。山石（SS）、30 級境界、勳章、標框與靚號 UID 僅屬社群虛擬互動權益，不具法定貨幣價值亦不可兌現。',
    },
    privacy: {
      title: '隱私政策',
      desc: '{siteName}（{siteHost}）隱私政策：資料最小化原則、帳號安全加密、真實 Cookie 與本地儲存明細表、自建無 Cookie 統計退出控制、資料保留期限與用戶隱私權利。',
      summary:
        '{siteName}（{siteHost}）堅持資料最小化原則，不出售個人資料，不接入第三方廣告追蹤網路。本文詳列全站真實 Cookie、localStorage/sessionStorage 鍵名、安全加密方式、保留期限、註銷清理範圍與自助管理入口。',
    },
    rules: {
      title: '社群規則與治理手冊',
      desc: '{siteName}（{siteHost}）社群規則全書：帳號與邀請連帶責任、六類結構化話題與頻控表、簽到與山石獲取規則、30 級成長境界、市集與 6 款遊藝參數、圖片上傳與四級階梯處置。',
      summary:
        '{siteName}（{siteHost}）倡導秩序、克制與真誠交流。本文全面公開註冊與邀請機制、發帖禮儀與頻控上限、山石收支與 30 級境界階梯、市集與 6 款遊藝公平規則、十條禁止紅線及四級階梯治理申訴流程。',
    },
  },
  en: {
    terms: {
      title: 'Terms of Service',
      desc: 'Terms of Service for {siteName} ({siteHost}): accounts & numeric UIDs, UGC licensing & copyright notices, Forum governance, Shanshi virtual points disclaimer, non-gambling Arcade rules, and liability limits.',
      summary:
        'These Terms govern accounts, publications, the Forum, Shanshi Market, and Shanshi Arcade on {siteName} ({siteHost}). Shanshi (SS), 30 growth levels, medals, frames, and vanity UIDs are non-cash virtual community items with zero monetary value.',
    },
    privacy: {
      title: 'Privacy Policy',
      desc: 'Privacy Policy for {siteName} ({siteHost}): data minimization, scrypt & AES-256-GCM encryption, full Cookie & localStorage inventory, cookieless analytics opt-out, retention windows, and user rights.',
      summary:
        '{siteName} ({siteHost}) practices strict data minimization, never sells personal data, and embeds no ad-tech trackers. This policy discloses exact cookies, storage keys, third-party infrastructure, retention schedules, deletion scope, and self-service controls.',
    },
    rules: {
      title: 'Community Rules & Handbook',
      desc: 'Community Rules & Handbook for {siteName} ({siteHost}): account & invite responsibility, 6 structured thread formats, rate limits, Shanshi earn/spend & 30-level ladder, Market & 6 Arcade game specs, upload rules, and 4-tier enforcement.',
      summary:
        '{siteName} ({siteHost}) values order, restraint, and authentic discussion. This handbook specifies registration, invites, posting etiquette, API rate limits, Shanshi economy, 30 growth levels, 6 Arcade games, prohibited conduct, and 4-tier moderation.',
    },
  },
  ja: {
    terms: {
      title: '利用規約',
      desc: '{siteName}（{siteHost}）利用規約：アカウント・数字UID、投稿コンテンツのライセンスと著作権通知、フォーラム運営、山石ポイントおよび遊芸（非ギャンブル）に関する免責事項。',
      summary:
        '本規約は {siteName}（{siteHost}）のアカウント登録、記事、フォーラム、山石市場、山石遊芸に適用されます。山石（SS）・30段階ランク・勲章・フレーム・良番UIDは現金価値を持たないコミュニティ内バーチャル特典です。',
    },
    privacy: {
      title: 'プライバシーポリシー',
      desc: '{siteName}（{siteHost}）プライバシーポリシー：データ最小化、暗号化保護、CookieおよびlocalStorage一覧、自社統計オプトアウト、保持期間とユーザーの権利。',
      summary:
        '{siteName}（{siteHost}）は個人データを販売せず広告トラッカーも導入しません。実際に使用しているCookie、localStorageキー、保持期間、退会時の削除範囲、セルフサービス管理窓口をすべて明示しています。',
    },
    rules: {
      title: 'コミュニティルール・運用手引',
      desc: '{siteName}（{siteHost}）コミュニティルール：アカウントと招待責任、6種の構造化トピックとレート制限、山石獲得と30段階ランク、市場と6種遊芸ルール、禁止行為と4段階処分基準。',
      summary:
        '{siteName}（{siteHost}）は秩序と誠実な対話を重視します。登録・招待、投稿作法と頻度制限、山石経済と30段階ランク、市場・遊芸仕様、10項目の禁止事項および4段階モデレーションと異議申立てを詳述します。',
    },
  },
  ko: {
    terms: {
      title: '서비스 이용약관',
      desc: '{siteName}({siteHost}) 서비스 이용약관: 계정 및 숫자 UID 규정, 콘텐츠 라이선스 및 저작권 신고, 포럼 운영, 산석 가상 포인트 및 아케이드 비도박 고지, 책임 한계.',
      summary:
        '본 약관은 {siteName}({siteHost})의 회원가입, 게시글, 포럼, 산석 마켓 및 아케이드 이용에 적용됩니다. 산석(SS), 30단계 등급, 훈장, 프레임 및 레어 UID는 현금 가치가 없는 커뮤니티 전용 가상 혜택입니다.',
    },
    privacy: {
      title: '개인정보 처리방침',
      desc: '{siteName}({siteHost}) 개인정보 처리방침: 최소 수집 원칙, 암호화 보안, 실제 쿠키 및 로컬스토리지 목록, 자체 통계 거부 설정, 보관 기간 및 이용자 권리.',
      summary:
        '{siteName}({siteHost})는 개인정보를 판매하지 않으며 외부 광고 추적기를 사용하지 않습니다. 실제 쿠키와 저장소 키, 보관 기간, 탈퇴 시 삭제 범위 및 셀프서비스 관리 경로를 투명하게 공개합니다.',
    },
    rules: {
      title: '커뮤니티 규칙 및 운영 핸드북',
      desc: '{siteName}({siteHost}) 커뮤니티 규칙: 계정·초대 책임, 6종 구조화 토픽과 호출 제한, 출석·산석 획득 및 30단계 등급, 마켓·6종 아케이드 규정, 금지 행위와 4단계 제재 기준.',
      summary:
        '{siteName}({siteHost})는 질서와 진정성 있는 교류를 지향합니다. 가입·초대, 게시 예절, 요청 빈도 제한, 산석 경제와 30단계 등급, 마켓·아케이드 세부 규칙, 10대 금지 행위 및 4단계 제재와 이의신청을 안내합니다.',
    },
  },
  ru: {
    terms: {
      title: 'Условия использования',
      desc: 'Условия использования {siteName} ({siteHost}): аккаунты и числовые UID, лицензия на контент, круги, виртуальные баллы Shanshi, неазартный статус аркады и ограничение ответственности.',
      summary:
        'Настоящие Условия регулируют работу аккаунтов, публикаций, Кругов, Маркета и Аркады на {siteName} ({siteHost}). Баллы Shanshi (SS), 30 уровней, медали, рамки и красивые UID не имеют денежной стоимости и не обмениваются на реальные деньги.',
    },
    privacy: {
      title: 'Политика конфиденциальности',
      desc: 'Политика конфиденциальности {siteName} ({siteHost}): минимизация данных, шифрование scrypt и AES-256-GCM, полный список Cookie и localStorage, отказ от аналитики, сроки хранения и права пользователей.',
      summary:
        '{siteName} ({siteHost}) придерживается принципа минимизации данных, не продаёт персональные данные и не использует рекламные трекеры. Раскрыты реальные Cookie, ключи хранилища, сроки хранения, порядок удаления и инструменты управления.',
    },
    rules: {
      title: 'Правила и справочник сообщества',
      desc: 'Правила сообщества {siteName} ({siteHost}): аккаунты и приглашения, 6 форматов тем и лимиты запросов, экономика Shanshi и 30 уровней, Маркет и 6 игр Аркады, загрузки, запреты и 4-уровневая модерация.',
      summary:
        '{siteName} ({siteHost}) ценит порядок, сдержанность и содержательный диалог. Подробно описаны регистрация, приглашения, лимиты API, начисление Shanshi, 30 уровней, правила Маркета и Аркады, 10 красных линий и 4-уровневая шкала мер.',
    },
  },
  fr: {
    terms: {
      title: 'Conditions d’utilisation',
      desc: 'Conditions d’utilisation de {siteName} ({siteHost}) : comptes et UID numériques, licence de contenu, Forum, points virtuels Shanshi, clause non-jeu d’argent de l’Arcade et limites de responsabilité.',
      summary:
        'Ces conditions régissent les comptes, publications, Forum, Marché et Arcade sur {siteName} ({siteHost}). Les points Shanshi (SS), 30 niveaux, médailles, cadres et UID de prestige sont purement virtuels et sans valeur monétaire.',
    },
    privacy: {
      title: 'Politique de confidentialité',
      desc: 'Politique de confidentialité de {siteName} ({siteHost}) : minimisation des données, chiffrement scrypt/AES-256-GCM, inventaire complet des cookies et localStorage, opt-out analytique, conservation et droits.',
      summary:
        '{siteName} ({siteHost}) applique la minimisation des données, ne vend jamais vos informations et n’intègre aucun traceur publicitaire. Ce document détaille les cookies réels, clés de stockage, durées de conservation, suppression et contrôles.',
    },
    rules: {
      title: 'Règles et manuel de la communauté',
      desc: 'Règles de {siteName} ({siteHost}) : comptes et invitations, 6 formats de sujets et limites de débit, économie Shanshi et 30 niveaux, Marché et 6 jeux d’Arcade, médias, interdits et modération à 4 niveaux.',
      summary:
        '{siteName} ({siteHost}) promeut l’ordre et les échanges sincères. Ce manuel détaille l’inscription, les invitations, les limites d’API, les gains Shanshi, les 30 niveaux, le Marché, les 6 jeux d’Arcade, les 10 lignes rouges et les recours.',
    },
  },
  de: {
    terms: {
      title: 'Nutzungsbedingungen',
      desc: 'Nutzungsbedingungen für {siteName} ({siteHost}): Konten und numerische UIDs, Inhaltslizenzen, Forum, virtuelle Shanshi-Punkte, Nicht-Glücksspiel-Hinweis für die Arcade und Haftungsgrenzen.',
      summary:
        'Diese Bedingungen regeln Registrierung, Beiträge, Forum, Markt und Arcade auf {siteName} ({siteHost}). Shanshi (SS), 30 Stufen, Medaillen, Rahmen und Wunsch-UIDs sind rein virtuelle Community-Objekte ohne Geldwert.',
    },
    privacy: {
      title: 'Datenschutzerklärung',
      desc: 'Datenschutzerklärung für {siteName} ({siteHost}): Datenminimierung, scrypt- & AES-256-GCM-Schutz, vollständiges Cookie- & localStorage-Verzeichnis, Analyse-Opt-out, Speicherfristen und Betroffenenrechte.',
      summary:
        '{siteName} ({siteHost}) verfolgt strikte Datenminimierung, verkauft keine personenbezogenen Daten und bindet keine Werbe-Tracker ein. Alle realen Cookies, Speicher-Schlüssel, Fristen, Löschumfang und Kontrollen sind offengelegt.',
    },
    rules: {
      title: 'Community-Regeln & Handbuch',
      desc: 'Community-Regeln für {siteName} ({siteHost}): Konten & Einladungen, 6 Themenformate & Rate-Limits, Shanshi-Ökonomie & 30 Stufen, Markt & 6 Arcade-Spiele, Uploads, Verbote und 4-Stufen-Moderation.',
      summary:
        '{siteName} ({siteHost}) steht für Ordnung und authentischen Austausch. Dieses Handbuch regelt Registrierung, Einladungen, API-Limits, Shanshi-Punkte, 30 Wachstumsstufen, Markt, 6 Arcade-Spiele, 10 rote Linien und Einsprüche.',
    },
  },
  es: {
    terms: {
      title: 'Términos de servicio',
      desc: 'Términos de servicio de {siteName} ({siteHost}): cuentas y UID numéricos, licencia de contenido, Foro, puntos virtuales Shanshi, aviso de no apuestas en Arcade y límites de responsabilidad.',
      summary:
        'Estos términos regulan el registro, publicaciones, Foro, Mercado y Arcade en {siteName} ({siteHost}). Shanshi (SS), 30 niveles, medallas, marcos y UID especiales son elementos virtuales sin valor monetario real.',
    },
    privacy: {
      title: 'Política de privacidad',
      desc: 'Política de privacidad de {siteName} ({siteHost}): minimización de datos, cifrado scrypt y AES-256-GCM, inventario real de cookies y localStorage, exclusión de analítica, conservación y derechos.',
      summary:
        '{siteName} ({siteHost}) aplica minimización estricta de datos, nunca vende información personal ni usa rastreadores publicitarios. Aquí se detallan cookies reales, claves de almacenamiento, plazos, borrado y controles.',
    },
    rules: {
      title: 'Normas y manual de la comunidad',
      desc: 'Normas de {siteName} ({siteHost}): cuentas e invitaciones, 6 formatos de temas y límites de tasa, economía Shanshi y 30 niveles, Mercado y 6 juegos de Arcade, archivos, prohibiciones y escala de 4 niveles.',
      summary:
        '{siteName} ({siteHost}) promueve el orden y el diálogo honesto. Este manual detalla registro, invitaciones, límites de API, reglas de Shanshi, 30 niveles, Mercado, 6 juegos de Arcade, 10 prohibiciones y apelaciones.',
    },
  },
  pt: {
    terms: {
      title: 'Termos de serviço',
      desc: 'Termos de serviço de {siteName} ({siteHost}): contas e UIDs numéricos, licença de conteúdo, Fórum, pontos virtuais Shanshi, aviso de não aposta no Arcade e limites de responsabilidade.',
      summary:
        'Estes Termos regem o cadastro, publicações, Fórum, Mercado e Arcade em {siteName} ({siteHost}). Shanshi (SS), 30 níveis, medalhas, molduras e UIDs especiais são itens virtuais da comunidade sem valor monetário.',
    },
    privacy: {
      title: 'Política de privacidade',
      desc: 'Política de privacidade de {siteName} ({siteHost}): minimização de dados, criptografia scrypt e AES-256-GCM, lista real de cookies e localStorage, opt-out de analítica, retenção e direitos.',
      summary:
        '{siteName} ({siteHost}) pratica minimização de dados, nunca vende informações pessoais e não usa rastreadores publicitários. Este documento lista cookies reais, chaves de armazenamento, prazos, exclusão e controles.',
    },
    rules: {
      title: 'Regras e manual da comunidade',
      desc: 'Regras de {siteName} ({siteHost}): contas e convites, 6 formatos de tópicos e limites de taxa, economia Shanshi e 30 níveis, Mercado e 6 jogos de Arcade, uploads, proibições e escala de 4 níveis.',
      summary:
        '{siteName} ({siteHost}) valoriza ordem e diálogo sincero. Este manual detalha cadastro, convites, limites de API, ganhos Shanshi, 30 níveis, Mercado, 6 jogos de Arcade, 10 proibições e recursos.',
    },
  },
};

function resolveHostFromBaseUrl(baseUrl) {
  try {
    return new URL(String(baseUrl || 'https://example.com')).hostname || 'example.com';
  } catch {
    return 'example.com';
  }
}

function fillLegalSeo(template, { siteName, siteHost }) {
  return String(template || '')
    .replace(/\{siteName\}/g, siteName)
    .replace(/\{siteHost\}/g, siteHost);
}

export function buildLegalSsrMeta({ slug, reqLang = 'en', siteName = '山色', baseUrl = 'https://example.com' }) {
  const normalizedBase = String(baseUrl || 'https://example.com').replace(/\/+$/, '');
  const siteHost = resolveHostFromBaseUrl(normalizedBase);
  const pack = LEGAL_SEO[reqLang] || LEGAL_SEO.en;
  const rawItem = pack[slug] || LEGAL_SEO.en.terms;
  const title = fillLegalSeo(rawItem.title, { siteName, siteHost });
  const desc = fillLegalSeo(rawItem.desc, { siteName, siteHost });
  const summary = fillLegalSeo(rawItem.summary, { siteName, siteHost });
  const canonical = `${normalizedBase}/${slug}`;
  const fullTitle = `${title} · ${siteName}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description: desc,
    url: canonical,
    version: LEGAL_POLICY_VERSION,
    datePublished: LEGAL_EFFECTIVE_DATE,
    dateModified: LEGAL_UPDATED_DATE,
    isPartOf: {
      '@type': 'WebSite',
      name: siteName,
      url: `${normalizedBase}/`,
    },
  };
  const noscriptHtml = `<article><h1>${title}</h1><p>${summary}</p><p>Version: ${LEGAL_POLICY_VERSION} (${LEGAL_UPDATED_DATE})</p></article>`;
  return {
    title: fullTitle,
    description: desc,
    canonical,
    jsonLd,
    noscriptHtml,
  };
}
