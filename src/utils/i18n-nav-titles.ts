import type { Language } from './languages'

export interface NavTitlesCopy {
  circles: string
  login: string
  register: string
  account: string
  notifications: string
  unreadCount: (n: number) => string
  newThread: string
  modTitle: string
  replyAction: string
  recentThreads: string
  joinedCircles: string
  shanshiTitle: string
  arcadeTitle: string
}

const NAV_TITLES_I18N: Record<Language, NavTitlesCopy> = {
  zh: {
    circles: '论坛',
    login: '登录',
    register: '注册',
    account: '账号中心',
    notifications: '消息通知',
    unreadCount: (n) => `${n} 条未读`,
    newThread: '发布主题',
    modTitle: '板块治理台',
    replyAction: '回复',
    recentThreads: '论坛主题',
    joinedCircles: '关注板块',
    shanshiTitle: '山石市集',
    arcadeTitle: '山石游艺大厅',
  },
  'zh-TW': {
    circles: '論壇',
    login: '登入',
    register: '註冊',
    account: '帳號中心',
    notifications: '訊息通知',
    unreadCount: (n) => `${n} 則未讀`,
    newThread: '發表主題',
    modTitle: '板塊治理台',
    replyAction: '回覆',
    recentThreads: '論壇主題',
    joinedCircles: '關注板塊',
    shanshiTitle: '山石市集',
    arcadeTitle: '山石遊藝大廳',
  },
  en: {
    circles: 'Forum',
    login: 'Sign In',
    register: 'Register',
    account: 'Account',
    notifications: 'Notifications',
    unreadCount: (n) => `${n} unread`,
    newThread: 'New Topic',
    modTitle: 'Board Moderation Console',
    replyAction: 'Reply',
    recentThreads: 'Forum Topics',
    joinedCircles: 'Watched Boards',
    shanshiTitle: 'Shanshi Market',
    arcadeTitle: 'Shanshi Arcade',
  },
  ja: {
    circles: 'フォーラム',
    login: 'ログイン',
    register: '新規登録',
    account: 'アカウント',
    notifications: '通知',
    unreadCount: (n) => `未読 ${n} 件`,
    newThread: '新規スレッド',
    modTitle: 'ボード管理コンソール',
    replyAction: '返信',
    recentThreads: 'フォーラム投稿',
    joinedCircles: '注目ボード',
    shanshiTitle: '山石市集',
    arcadeTitle: '山石遊芸ホール',
  },
  ko: {
    circles: '포럼',
    login: '로그인',
    register: '회원가입',
    account: '내 계정',
    notifications: '알림',
    unreadCount: (n) => `읽지 않음 ${n}건`,
    newThread: '새 글 쓰기',
    modTitle: '게시판 관리 콘솔',
    replyAction: '답글',
    recentThreads: '포럼 토픽',
    joinedCircles: '구독 게시판',
    shanshiTitle: '산석 마켓',
    arcadeTitle: '산석 아케이드',
  },
  ru: {
    circles: 'Форум',
    login: 'Войти',
    register: 'Регистрация',
    account: 'Аккаунт',
    notifications: 'Уведомления',
    unreadCount: (n) => `Непрочитано: ${n}`,
    newThread: 'Новая тема',
    modTitle: 'Консоль модерации раздела',
    replyAction: 'Ответить',
    recentThreads: 'Темы форума',
    joinedCircles: 'Разделы форума',
    shanshiTitle: 'Маркет Shanshi',
    arcadeTitle: 'Аркада Shanshi',
  },
  fr: {
    circles: 'Forum',
    login: 'Connexion',
    register: 'Inscription',
    account: 'Compte',
    notifications: 'Notifications',
    unreadCount: (n) => `${n} non lues`,
    newThread: 'Nouveau sujet',
    modTitle: 'Modération du salon',
    replyAction: 'Répondre',
    recentThreads: 'Sujets du forum',
    joinedCircles: 'Salons suivis',
    shanshiTitle: 'Marché Shanshi',
    arcadeTitle: 'Arcade Shanshi',
  },
  de: {
    circles: 'Forum',
    login: 'Anmelden',
    register: 'Registrieren',
    account: 'Konto',
    notifications: 'Mitteilungen',
    unreadCount: (n) => `${n} ungelesen`,
    newThread: 'Neues Thema',
    modTitle: 'Bereichs-Moderation',
    replyAction: 'Antworten',
    recentThreads: 'Forum-Themen',
    joinedCircles: 'Abonnierte Boards',
    shanshiTitle: 'Shanshi-Markt',
    arcadeTitle: 'Shanshi-Arcade',
  },
  es: {
    circles: 'Foro',
    login: 'Iniciar sesión',
    register: 'Registrarse',
    account: 'Cuenta',
    notifications: 'Notificaciones',
    unreadCount: (n) => `${n} sin leer`,
    newThread: 'Nuevo hilo',
    modTitle: 'Moderación del foro',
    replyAction: 'Responder',
    recentThreads: 'Temas del foro',
    joinedCircles: 'Foros seguidos',
    shanshiTitle: 'Mercado Shanshi',
    arcadeTitle: 'Arcade Shanshi',
  },
  pt: {
    circles: 'Fórum',
    login: 'Entrar',
    register: 'Cadastrar',
    account: 'Conta',
    notifications: 'Notificações',
    unreadCount: (n) => `${n} não lidas`,
    newThread: 'Novo tópico',
    modTitle: 'Moderação do fórum',
    replyAction: 'Responder',
    recentThreads: 'Tópicos do fórum',
    joinedCircles: 'Fóruns seguidos',
    shanshiTitle: 'Mercado Shanshi',
    arcadeTitle: 'Arcade Shanshi',
  },
}

export function getNavTitlesI18n(lang: Language): NavTitlesCopy {
  return NAV_TITLES_I18N[lang] || NAV_TITLES_I18N.en
}
