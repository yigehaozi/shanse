import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TRANSLATIONS, type Language } from '../utils/constants'
import { api, ApiError, GuestbookAvatar, type PublicMessage } from './shared'
import EmojiPicker from './EmojiPicker'
import { hydrateSwissEmojisInHtml, renderTextWithSwissEmojis } from './swissEmojis'
import { Link } from '../router'
import { UserCardTrigger } from '../blog/UserHoverCard'
import { useAuth } from '../auth/AuthContext'
import { RoleBadge } from '../components/RoleBadge'
import { UidBadge } from '../components/UidBadge'
import { AiAssistantAvatar, AiAssistantIcon, CloseIcon, PlusIcon, UserIcon } from '../components/SwissIcons'
import { AiThinkingCard, useAiInvocationPoller } from '../components/AiThinkingCard'
import { getAiUiCopy, resolveAiTriggerFeedback, type AiTriggerResult, type PendingAiInvocation } from '../utils/i18n-ai'
import { toast } from '../components/SwissToast'
import { SwissPowCaptcha, type SwissPowCaptchaHandle } from '../components/SwissPowCaptcha'
import { isPowScopeRequired } from '../components/powSolver'
import { getPowUiCopy, isPowErrorCode, translatePowError } from '../components/powUiI18n'
import { emitRewardToast, notifyEconomyChanged, useEconomyConfig, type CoinRewardHint } from '../economy/economyApi'
import { getFloorStyleClass, StyledUserName } from '../economy/UserCosmetics'
import { formatCurrencyName } from '../utils/i18n-economy'
import './guestbook.css'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface SignedGuestbookCopy {
  memberUsing: string
  staffInstant: string
  postedPublished: string
  guestHint: string
  signInBtn: string
}

const SIGNED_GUESTBOOK_COPY: Record<Language, SignedGuestbookCopy> = {
  zh: {
    memberUsing: '已自动复用当前登录身份',
    staffInstant: '员工身份 · 发送后直接上墙',
    postedPublished: '已发布上墙，谢谢你的足迹。',
    guestHint: '可直接游客留言，或登录账号投递',
    signInBtn: '登录账号',
  },
  'zh-TW': {
    memberUsing: '已自動使用目前登入身分',
    staffInstant: '團隊身分 · 送出後直接上牆',
    postedPublished: '已發佈上牆，謝謝你的足跡。',
    guestHint: '可直接訪客留言，或登入帳號送出',
    signInBtn: '登入帳號',
  },
  en: {
    memberUsing: 'Posting with your signed-in account',
    staffInstant: 'Staff identity · publishes immediately',
    postedPublished: 'Published on the wall. Thank you for leaving a trace.',
    guestHint: 'Post as a guest below, or sign in first',
    signInBtn: 'Sign in',
  },
  ja: {
    memberUsing: 'ログイン中のアカウント情報を使用します',
    staffInstant: 'スタッフ権限 · 送信後すぐに掲載',
    postedPublished: '公開しました。足跡をありがとうございます。',
    guestHint: 'ゲストとして送信するか、ログインして投稿できます',
    signInBtn: 'ログイン',
  },
  ko: {
    memberUsing: '로그인한 계정 정보를 자동으로 사용합니다',
    staffInstant: '운영진 권한 · 전송 즉시 게시',
    postedPublished: '방명록에 바로 게시되었습니다.',
    guestHint: '게스트로 남기거나 로그인하여 작성할 수 있습니다',
    signInBtn: '로그인',
  },
  ru: {
    memberUsing: 'Используется ваш текущий аккаунт',
    staffInstant: 'Команда · публикуется сразу',
    postedPublished: 'Опубликовано на стене. Спасибо за след!',
    guestHint: 'Напишите как гость или войдите в аккаунт',
    signInBtn: 'Войти',
  },
  fr: {
    memberUsing: 'Publication avec votre compte connecté',
    staffInstant: 'Équipe · publié immédiatement',
    postedPublished: 'Publié sur le mur. Merci pour votre trace.',
    guestHint: 'Écrivez en tant qu’invité ou connectez-vous',
    signInBtn: 'Connexion',
  },
  de: {
    memberUsing: 'Verwendet dein angemeldetes Konto',
    staffInstant: 'Team · erscheint sofort',
    postedPublished: 'Direkt veröffentlicht. Danke für deine Spur.',
    guestHint: 'Als Gast schreiben oder zuerst anmelden',
    signInBtn: 'Anmelden',
  },
  es: {
    memberUsing: 'Publicando con tu cuenta iniciada',
    staffInstant: 'Equipo · se publica al instante',
    postedPublished: 'Publicado en el muro. Gracias por tu huella.',
    guestHint: 'Escribe como invitado o inicia sesión primero',
    signInBtn: 'Iniciar sesión',
  },
  pt: {
    memberUsing: 'Publicando com sua conta conectada',
    staffInstant: 'Equipe · publicado imediatamente',
    postedPublished: 'Publicado no mural. Obrigado pelo recado.',
    guestHint: 'Escreva como visitante ou entre primeiro',
    signInBtn: 'Entrar',
  },
}

const messageTime = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function safeRandomUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function estimateCardWeight(body: string): number {
  const paragraphs = body.split('\n')
  let lines = 0
  for (const p of paragraphs) {
    lines += Math.max(1, Math.ceil([...p].length / 18))
  }
  return 88 + lines * 24
}

interface GuestbookLabels {
  composerTitle: string
  streamCount: (n: number, more: boolean) => string
  placeholder: string
  nameLabel: string
  namePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  bodyLabel: string
  submit: string
  sending: string
  shortcutHint: string
  review: string
  emoji: string
  close: string
  empty: string
  loading: string
  loadMore: string
  retry: string
  posted: string
  invalidName: string
  invalidEmail: string
  invalidBody: string
  failed: string
  loadFailed: string
  rate: string
  profile: string
  noName: string
  found: string
}

const labels: Record<Language, GuestbookLabels> = {
  zh: {
    composerTitle: '留下一句',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} 条`,
    placeholder: '一句话就好——你从哪座城市漂到这里？或此刻的一个念头…',
    nameLabel: '昵称',
    namePlaceholder: '你的昵称',
    emailLabel: '邮箱（选填）',
    emailPlaceholder: '匹配 Gravatar 头像，不公开',
    bodyLabel: '留言',
    submit: '投递',
    sending: '发送中…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: '审核通过后展示',
    emoji: '插入表情',
    close: '关闭',
    empty: '这里还安静。你的到访已在地球上点亮了一个点——留句话，给它一个名字。',
    loading: '正在读取留言…',
    loadMore: '加载更多',
    retry: '重试',
    posted: '已收到。审核通过后，它会和全球访客的痕迹放在一起。',
    invalidName: '请填写 1–32 字的昵称。',
    invalidEmail: '邮箱格式不正确。',
    invalidBody: '请填写 1–1000 字的留言内容。',
    failed: '提交失败，你写下的内容已保留。',
    loadFailed: '暂时无法加载访客留言。',
    rate: '操作太频繁了，请稍后再试。',
    profile: '正在匹配公开资料…',
    noName: '未找到公开昵称，请手动填写。',
    found: '已自动填入公开昵称，可随时修改。',
  },
  'zh-TW': {
    composerTitle: '留下一句',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} 則`,
    placeholder: '一句話就好——你從哪座城市漂到這裡？或此刻的一個念頭…',
    nameLabel: '暱稱',
    namePlaceholder: '你的暱稱',
    emailLabel: '信箱（選填）',
    emailPlaceholder: '比對 Gravatar 頭像，不公開',
    bodyLabel: '留言',
    submit: '送出',
    sending: '傳送中…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: '審核通過後顯示',
    emoji: '插入表情',
    close: '關閉',
    empty: '這裡還很安靜。你的到訪已在地球上點亮一個點——留句話，給它一個名字。',
    loading: '正在讀取留言…',
    loadMore: '載入更多',
    retry: '重試',
    posted: '已收到。審核通過後，它會與全球訪客的痕跡並列。',
    invalidName: '請填寫 1–32 字元的暱稱。',
    invalidEmail: '信箱格式不正確。',
    invalidBody: '請填寫 1–1000 字元的留言內容。',
    failed: '送出失敗，你寫下的內容已保留。',
    loadFailed: '暫時無法載入訪客留言。',
    rate: '操作過於頻繁，請稍後再試。',
    profile: '正在比對公開資料…',
    noName: '未找到公開暱稱，請手動填寫。',
    found: '已自動填入公開暱稱，可隨時修改。',
  },
  en: {
    composerTitle: 'Write a trace',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} notes`,
    placeholder: 'One line is enough — which city did you drift in from? Or just a passing thought…',
    nameLabel: 'Name',
    namePlaceholder: 'Your name',
    emailLabel: 'Email (Optional)',
    emailPlaceholder: 'Gravatar avatar — stays private',
    bodyLabel: 'Message',
    submit: 'Send',
    sending: 'Sending…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Shown after a quick review',
    emoji: 'Insert emoji',
    close: 'Close',
    empty: 'Quiet here. Your visit already lit a dot on the globe — leave a line and give it a name.',
    loading: 'Loading notes…',
    loadMore: 'Load more',
    retry: 'Retry',
    posted: 'Received. After review, it will sit among traces from visitors around the world.',
    invalidName: 'Enter a name of 1–32 characters.',
    invalidEmail: 'Enter a valid email address.',
    invalidBody: 'Enter a message of 1–1000 characters.',
    failed: 'Could not submit. Your text is preserved.',
    loadFailed: 'Visitor notes are temporarily unavailable.',
    rate: 'Too many requests. Please try again later.',
    profile: 'Looking up public profile…',
    noName: 'No public name found. Please enter your name.',
    found: 'Public name filled in. You can edit it.',
  },
  ja: {
    composerTitle: 'ひとこと残す',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} 件`,
    placeholder: 'ひとことで十分です——どの街から流れ着きましたか？それとも今の思い付きを…',
    nameLabel: '名前',
    namePlaceholder: 'お名前',
    emailLabel: 'メール（任意）',
    emailPlaceholder: 'Gravatar アイコン用・非公開',
    bodyLabel: 'メッセージ',
    submit: '送信',
    sending: '送信中…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: '確認後に掲載されます',
    emoji: '絵文字を挿入',
    close: '閉じる',
    empty: 'まだ静かです。あなたの訪問は地球上にひとつの点を灯しました——名前を添えてみてください。',
    loading: '読み込み中…',
    loadMore: 'もっと読み込む',
    retry: '再試行',
    posted: '受け取りました。確認後、世界中の訪問者の足跡と並んで表示されます。',
    invalidName: '名前は 1〜32 文字で入力してください。',
    invalidEmail: '正しいメールアドレスを入力してください。',
    invalidBody: 'メッセージは 1〜1000 文字で入力してください。',
    failed: '送信に失敗しました。入力内容は保持されています。',
    loadFailed: 'メッセージを一時的に読み込めません。',
    rate: '送信回数が多すぎます。しばらくしてからお試しください。',
    profile: '公開プロフィールを照会中…',
    noName: '公開名が見つかりませんでした。手動で入力してください。',
    found: '公開名を自動入力しました。自由に変更できます。',
  },
  ko: {
    composerTitle: '한 줄 남기기',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''}건`,
    placeholder: '한 줄이면 충분해요 — 어느 도시에서 이곳으로 흘러왔나요? 혹은 지금 스친 생각을…',
    nameLabel: '이름',
    namePlaceholder: '닉네임',
    emailLabel: '이메일 (선택)',
    emailPlaceholder: 'Gravatar 아바타 연동 · 비공개',
    bodyLabel: '메시지',
    submit: '전송',
    sending: '전송 중…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: '간단한 검토 후 표시됩니다',
    emoji: '이모지 넣기',
    close: '닫기',
    empty: '아직 고요합니다. 당신의 방문으로 지구본 위에 점 하나가 켜졌어요 — 한 줄을 남겨 이름을 붙여 보세요.',
    loading: '방명록 불러오는 중…',
    loadMore: '더 보기',
    retry: '다시 시도',
    posted: '접수되었습니다. 검토 후 전 세계 방문객의 흔적과 함께 놓입니다.',
    invalidName: '이름은 1–32자로 입력해 주세요.',
    invalidEmail: '올바른 이메일 주소를 입력해 주세요.',
    invalidBody: '메시지는 1–1000자로 입력해 주세요.',
    failed: '전송하지 못했습니다. 작성한 내용은 그대로 보존됩니다.',
    loadFailed: '방명록을 일시적으로 불러올 수 없습니다.',
    rate: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
    profile: '공개 프로필 조회 중…',
    noName: '공개 이름을 찾지 못했습니다. 직접 입력해 주세요.',
    found: '공개 이름을 자동으로 채웠습니다. 언제든 수정할 수 있어요.',
  },
  ru: {
    composerTitle: 'Оставить след',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} зап.`,
    placeholder: 'Достаточно одной строки — из какого вы города? Или просто случайная мысль…',
    nameLabel: 'Имя',
    namePlaceholder: 'Ваше имя',
    emailLabel: 'Email (необязательно)',
    emailPlaceholder: 'Аватар Gravatar — не публикуется',
    bodyLabel: 'Сообщение',
    submit: 'Отправить',
    sending: 'Отправка…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Появится после быстрой проверки',
    emoji: 'Вставить эмодзи',
    close: 'Закрыть',
    empty: 'Здесь пока тихо. Ваш визит уже зажёг точку на глобусе — оставьте строку и дайте ей имя.',
    loading: 'Загрузка записей…',
    loadMore: 'Загрузить ещё',
    retry: 'Повторить',
    posted: 'Получено. После проверки запись появится среди следов посетителей со всего мира.',
    invalidName: 'Введите имя от 1 до 32 символов.',
    invalidEmail: 'Введите корректный адрес email.',
    invalidBody: 'Введите сообщение от 1 до 1000 символов.',
    failed: 'Не удалось отправить. Ваш текст сохранён.',
    loadFailed: 'Записи посетителей временно недоступны.',
    rate: 'Слишком много запросов. Попробуйте позже.',
    profile: 'Поиск публичного профиля…',
    noName: 'Публичное имя не найдено. Введите его вручную.',
    found: 'Публичное имя подставлено. Его можно изменить.',
  },
  fr: {
    composerTitle: 'Écrire une trace',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} notes`,
    placeholder: 'Une ligne suffit — de quelle ville venez-vous ? Ou simplement une pensée de passage…',
    nameLabel: 'Nom',
    namePlaceholder: 'Votre nom',
    emailLabel: 'E-mail (facultatif)',
    emailPlaceholder: 'Avatar Gravatar — reste privé',
    bodyLabel: 'Message',
    submit: 'Envoyer',
    sending: 'Envoi…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Affiché après une brève validation',
    emoji: 'Insérer un émoji',
    close: 'Fermer',
    empty: 'C’est encore calme ici. Votre visite a déjà allumé un point sur le globe — laissez une ligne.',
    loading: 'Chargement des notes…',
    loadMore: 'Charger plus',
    retry: 'Réessayer',
    posted: 'Reçu. Après validation, votre trace rejoindra celles des visiteurs du monde entier.',
    invalidName: 'Saisissez un nom de 1 à 32 caractères.',
    invalidEmail: 'Saisissez une adresse e-mail valide.',
    invalidBody: 'Saisissez un message de 1 à 1000 caractères.',
    failed: 'Impossible d’envoyer. Votre texte est conservé.',
    loadFailed: 'Les notes des visiteurs sont temporairement indisponibles.',
    rate: 'Trop de requêtes. Veuillez réessayer plus tard.',
    profile: 'Recherche du profil public…',
    noName: 'Aucun nom public trouvé. Veuillez le saisir.',
    found: 'Nom public renseigné. Vous pouvez le modifier.',
  },
  de: {
    composerTitle: 'Spur schreiben',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} Einträge`,
    placeholder: 'Eine Zeile reicht — aus welcher Stadt kommst du vorbei? Oder einfach ein Gedanke…',
    nameLabel: 'Name',
    namePlaceholder: 'Dein Name',
    emailLabel: 'E-Mail (optional)',
    emailPlaceholder: 'Gravatar-Avatar — bleibt privat',
    bodyLabel: 'Nachricht',
    submit: 'Senden',
    sending: 'Wird gesendet…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Erscheint nach kurzer Prüfung',
    emoji: 'Emoji einfügen',
    close: 'Schließen',
    empty: 'Noch ganz still hier. Dein Besuch hat bereits einen Punkt auf dem Globus erhellt — hinterlasse eine Zeile.',
    loading: 'Einträge werden geladen…',
    loadMore: 'Mehr laden',
    retry: 'Erneut versuchen',
    posted: 'Erhalten. Nach kurzer Prüfung erscheint dein Eintrag bei den Spuren aus aller Welt.',
    invalidName: 'Gib einen Namen mit 1–32 Zeichen ein.',
    invalidEmail: 'Gib eine gültige E-Mail-Adresse ein.',
    invalidBody: 'Gib eine Nachricht mit 1–1000 Zeichen ein.',
    failed: 'Senden fehlgeschlagen. Dein Text bleibt erhalten.',
    loadFailed: 'Besuchereinträge sind vorübergehend nicht verfügbar.',
    rate: 'Zu viele Anfragen. Bitte später erneut versuchen.',
    profile: 'Öffentliches Profil wird gesucht…',
    noName: 'Kein öffentlicher Name gefunden. Bitte manuell eingeben.',
    found: 'Öffentlicher Name übernommen. Du kannst ihn bearbeiten.',
  },
  es: {
    composerTitle: 'Escribir huella',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} notas`,
    placeholder: 'Basta una línea: ¿desde qué ciudad llegaste hasta aquí? O un pensamiento pasajero…',
    nameLabel: 'Nombre',
    namePlaceholder: 'Tu nombre',
    emailLabel: 'Correo (opcional)',
    emailPlaceholder: 'Avatar Gravatar — sigue siendo privado',
    bodyLabel: 'Mensaje',
    submit: 'Enviar',
    sending: 'Enviando…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Se muestra tras una breve revisión',
    emoji: 'Insertar emoji',
    close: 'Cerrar',
    empty: 'Todo tranquilo por aquí. Tu visita ya encendió un punto en el globo: deja una línea y dale nombre.',
    loading: 'Cargando notas…',
    loadMore: 'Cargar más',
    retry: 'Reintentar',
    posted: 'Recibido. Tras la revisión, aparecerá junto a las huellas de visitantes de todo el mundo.',
    invalidName: 'Introduce un nombre de 1 a 32 caracteres.',
    invalidEmail: 'Introduce un correo electrónico válido.',
    invalidBody: 'Introduce un mensaje de 1 a 1000 caracteres.',
    failed: 'No se pudo enviar. Tu texto se ha conservado.',
    loadFailed: 'Las notas de visitantes no están disponibles temporalmente.',
    rate: 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.',
    profile: 'Buscando perfil público…',
    noName: 'No se encontró nombre público. Escríbelo manualmente.',
    found: 'Nombre público completado. Puedes editarlo.',
  },
  pt: {
    composerTitle: 'Deixar recado',
    streamCount: (n: number, more: boolean) => `${n}${more ? '+' : ''} notas`,
    placeholder: 'Uma linha basta — de qual cidade você chegou até aqui? Ou um pensamento de momento…',
    nameLabel: 'Nome',
    namePlaceholder: 'Seu nome',
    emailLabel: 'E-mail (opcional)',
    emailPlaceholder: 'Avatar Gravatar — permanece privado',
    bodyLabel: 'Mensagem',
    submit: 'Enviar',
    sending: 'Enviando…',
    shortcutHint: '⌘/Ctrl + ↵',
    review: 'Exibido após uma breve revisão',
    emoji: 'Inserir emoji',
    close: 'Fechar',
    empty: 'Silêncio por aqui. Sua visita já acendeu um ponto no globo — deixe uma linha e dê um nome a ele.',
    loading: 'Carregando notas…',
    loadMore: 'Carregar mais',
    retry: 'Tentar novamente',
    posted: 'Recebido. Após revisão, ficará junto aos rastros de visitantes do mundo todo.',
    invalidName: 'Informe um nome de 1 a 32 caracteres.',
    invalidEmail: 'Informe um endereço de e-mail válido.',
    invalidBody: 'Informe uma mensagem de 1 a 1000 caracteres.',
    failed: 'Não foi possível enviar. Seu texto foi preservado.',
    loadFailed: 'As notas de visitantes estão temporariamente indisponíveis.',
    rate: 'Muitas solicitações. Tente novamente mais tarde.',
    profile: 'Consultando perfil público…',
    noName: 'Nenhum nome público encontrado. Preencha manualmente.',
    found: 'Nome público preenchido. Você pode editá-lo.',
  },
}

interface GuestbookSectionProps {
  active: boolean
  language: Language
}

export function GuestbookSection({ active, language }: GuestbookSectionProps) {
  const t = labels[language]
  const sc = SIGNED_GUESTBOOK_COPY[language] || SIGNED_GUESTBOOK_COPY.en
  const writeLabel = TRANSLATIONS[language].guestbook.writeButton
  const { user, powCaptcha, aiConfig, openAuthModal, refreshUnread } = useAuth()
  const ecoCfg = useEconomyConfig()
  const ecoSym = ecoCfg?.currencySymbol || 'SS'
  const aiCopy = getAiUiCopy(language)
  const isStaffUser = Boolean(user && user.role !== 'member')
  const powRequired = isPowScopeRequired(powCaptcha, 'guestbook', Boolean(user))
  const powRef = useRef<SwissPowCaptchaHandle | null>(null)
  const [powToken, setPowToken] = useState<string | null>(null)
  const [powHighlight, setPowHighlight] = useState(false)

  const dialogRef = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const composerInputRef = useRef<HTMLTextAreaElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const emojiButtonRef = useRef<HTMLButtonElement>(null)
  const emojiBoxRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const selection = useRef({ start: 0, end: 0 })
  const handTyped = useRef(false)
  const request = useRef({ fingerprint: '', id: '' })
  const nextOffset = useRef(0)
  const loadController = useRef<AbortController>()

  const [messages, setMessages] = useState<PublicMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [colCount, setColCount] = useState<1 | 2 | 3>(3)
  const [composerOpen, setComposerOpen] = useState(false)

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [body, setBody] = useState('')
  const [seed, setSeed] = useState(safeRandomUUID)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [profileState, setProfileState] = useState<'profile' | 'noName' | 'found' | ''>('')
  const [sending, setSending] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)

  const hoverPauseRef = useRef(false)
  const cardHoverPauseRef = useRef(false)
  const focusPauseRef = useRef(false)
  const manualPauseUntilRef = useRef(0)
  const hasMoreRef = useRef(false)
  const loadingRef = useRef(false)
  const loadErrorRef = useRef(false)
  const loadMoreRef = useRef<() => void>(() => {})

  hasMoreRef.current = hasMore
  loadErrorRef.current = loadError
  const hasMessages = messages.length > 0

  const bodyCount = [...body].length
  const overLimit = bodyCount > 1000
  const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  const effectiveName = user ? [...(user.displayName || user.username)].slice(0, 32).join('') : name.trim()
  const effectiveEmail = user ? (user.email || '').trim() : email.trim()
  const effectiveSeed = user && UUID_RE.test(user.id) ? user.id : seed

  // Responsive 3 / 2 / 1 masonry column count (aligned with CSS skeleton & tablet breakpoints)
  useEffect(() => {
    const sync = () => {
      const w = window.innerWidth
      setColCount(w >= 1040 ? 3 : w >= 640 ? 2 : 1)
    }
    sync()
    window.addEventListener('resize', sync, { passive: true })
    return () => window.removeEventListener('resize', sync)
  }, [])

  // Sync native <dialog> open/close state cleanly
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (composerOpen) {
      if (!dialog.open) dialog.showModal()
      if (user) {
        requestAnimationFrame(() => composerInputRef.current?.focus())
      }
    } else if (dialog.open) {
      dialog.close()
    }
  }, [composerOpen, user])

  // Close composer automatically if user leaves guestbook mode
  useEffect(() => {
    if (!active && composerOpen) {
      setEmojiOpen(false)
      setComposerOpen(false)
    }
  }, [active, composerOpen])

  // Gentle vertical auto-drift + seamless infinite auto-loading while Mode 04 is active
  useEffect(() => {
    const el = viewportRef.current
    if (!el || !active || composerOpen || !hasMessages) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const coarsePointer = window.matchMedia('(pointer: coarse)')
    if (motionQuery.matches || coarsePointer.matches || window.innerWidth <= 900) return

    const PREFETCH_MARGIN = 320
    let raf = 0
    let lastTime = 0
    let floatTop = el.scrollTop
    let dwellUntil = performance.now() + 1800
    let direction: 1 | -1 = 1

    const step = (now: number) => {
      raf = 0
      if (document.hidden) return

      const maxScroll = el.scrollHeight - el.clientHeight
      const interacting =
        hoverPauseRef.current ||
        cardHoverPauseRef.current ||
        focusPauseRef.current ||
        now < manualPauseUntilRef.current

      // Automatically prefetch next page before reaching the bottom
      if (
        direction === 1 &&
        hasMoreRef.current &&
        !loadingRef.current &&
        !loadErrorRef.current &&
        maxScroll - el.scrollTop <= PREFETCH_MARGIN
      ) {
        loadMoreRef.current()
      }

      if (maxScroll > 10 && !interacting && now >= dwellUntil) {
        if (lastTime > 0) {
          const dt = Math.min(48, now - lastTime) / 1000
          if (Math.abs(el.scrollTop - floatTop) > 2.5) floatTop = el.scrollTop
          const speed = direction === 1 ? 26 : 48
          floatTop += direction * speed * dt
          if (floatTop >= maxScroll) {
            floatTop = maxScroll
            if (hasMoreRef.current && !loadErrorRef.current) {
              // Wait cleanly for the next page instead of bouncing early
              loadMoreRef.current()
            } else {
              direction = -1
              dwellUntil = now + 1800
            }
          } else if (floatTop <= 0) {
            floatTop = 0
            direction = 1
            dwellUntil = now + 1400
          }
          el.scrollTop = floatTop
        }
      } else {
        floatTop = el.scrollTop
      }

      lastTime = now
      raf = requestAnimationFrame(step)
    }

    const start = () => {
      if (!raf && !document.hidden && !motionQuery.matches) {
        lastTime = 0
        raf = requestAnimationFrame(step)
      }
    }

    const onVisibility = () => {
      if (document.hidden && raf) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (!document.hidden) {
        start()
      }
    }

    const onMotion = () => {
      if (motionQuery.matches && raf) {
        cancelAnimationFrame(raf)
        raf = 0
      } else {
        start()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    motionQuery.addEventListener('change', onMotion)
    start()

    return () => {
      if (raf) cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotion)
    }
  }, [active, composerOpen, hasMessages])

  async function load(offset = 0) {
    if (offset > 0 && (loadingRef.current || (loadController.current && !loadController.current.signal.aborted))) {
      return
    }
    loadController.current?.abort()
    const controller = new AbortController()
    loadController.current = controller
    loadingRef.current = true
    if (offset === 0) nextOffset.current = 0
    setLoading(true)
    setLoadError(false)
    try {
      const result = await api<{ messages: PublicMessage[]; hasMore: boolean }>(
        `/messages?offset=${offset}&limit=20`,
        { signal: controller.signal },
      )
      if (controller.signal.aborted) return
      nextOffset.current = offset + result.messages.length
      setMessages(current =>
        offset
          ? [...current, ...result.messages.filter(m => !current.some(old => old.id === m.id))]
          : result.messages,
      )
      setHasMore(result.hasMore && result.messages.length > 0)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setLoadError(true)
    } finally {
      if (loadController.current === controller) {
        loadController.current = undefined
        loadingRef.current = false
        setLoading(false)
      }
    }
  }

  loadMoreRef.current = () => {
    if (hasMoreRef.current && !loadingRef.current && !loadErrorRef.current) {
      void load(nextOffset.current)
    }
  }

  useEffect(() => {
    void load(0)
    return () => loadController.current?.abort()
  }, [])

  useEffect(() => {
    if (user) return
    setAvatarUrl(null)
    if (!handTyped.current) setName('')
    if (!email.trim() || !validEmail(email.trim())) {
      setProfileState('')
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setProfileState('profile')
      try {
        const profile = await api<{ name: string | null; avatarUrl: string | null }>('/profile', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setAvatarUrl(profile.avatarUrl)
        if (!handTyped.current && profile.name) setName(profile.name)
        setProfileState(handTyped.current ? '' : profile.name ? 'found' : 'noName')
      } catch {
        if (!controller.signal.aborted) setProfileState(handTyped.current ? '' : 'noName')
      }
    }, 500)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [email, user])

  useEffect(() => {
    if (!emojiOpen) return
    const outside = (event: PointerEvent) => {
      if (
        !emojiBoxRef.current?.contains(event.target as Node) &&
        !emojiButtonRef.current?.contains(event.target as Node)
      ) {
        setEmojiOpen(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
    }
  }, [emojiOpen])

  // Distribute into balanced gapless masonry columns (messages[0] always column 0 index 0)
  const columns = useMemo(() => {
    const cols: Array<Array<{ msg: PublicMessage; idx: number }>> = Array.from(
      { length: colCount },
      () => [],
    )
    const weights = new Array<number>(colCount).fill(0)
    messages.forEach((msg, idx) => {
      const w = estimateCardWeight(msg.body)
      let target = 0
      if (idx > 0) {
        for (let c = 1; c < colCount; c += 1) {
          if (weights[c] < weights[target]) target = c
        }
      }
      cols[target].push({ msg, idx })
      weights[target] += w
    })
    return cols
  }, [messages, colCount])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (sending) return

    const cleanName = effectiveName
    const cleanEmail = effectiveEmail
    const cleanBody = body.trim()

    if (!cleanName || [...cleanName].length > 32) {
      toast.error(t.invalidName)
      nameInputRef.current?.focus()
      return
    }
    if (cleanEmail && !validEmail(cleanEmail)) {
      toast.error(t.invalidEmail)
      emailInputRef.current?.focus()
      return
    }
    if (!cleanBody || [...cleanBody].length > 1000) {
      toast.error(t.invalidBody)
      composerInputRef.current?.focus()
      return
    }
    if (powRequired && powToken === null) {
      toast.warning(getPowUiCopy(language).toastRequired, undefined, 'pow-req')
      setPowHighlight(true)
      window.setTimeout(() => setPowHighlight(false), 900)
      return
    }

    const payload = { name: cleanName, email: cleanEmail, body: cleanBody, seed: effectiveSeed }
    const fingerprint = JSON.stringify(payload)
    if (request.current.fingerprint !== fingerprint) {
      request.current = { fingerprint, id: safeRandomUUID() }
    }

    setSending(true)
    setEmojiOpen(false)
    try {
      const res = await api<{
        id: string
        status?: 'published' | 'pending'
        coinReward?: CoinRewardHint
        aiTrigger?: AiTriggerResult
      }>('/messages', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          requestId: request.current.id,
          ...(powToken ? { powToken } : {}),
        }),
      })
      powRef.current?.reset()
      setBody('')
      selection.current = { start: 0, end: 0 }
      if (!user) setSeed(safeRandomUUID())
      if (res?.status === 'published') {
        if (res.coinReward?.awarded && res.coinReward.delta > 0) {
          emitRewardToast({
            message: sc.postedPublished,
            delta: res.coinReward.delta,
            unit: formatCurrencyName(language, ecoCfg),
            icon: 'coin',
          })
          notifyEconomyChanged()
        } else {
          toast.success(sc.postedPublished)
        }
        const aiFb = resolveAiTriggerFeedback(res.aiTrigger, language, ecoSym)
        if (aiFb) {
          if (aiFb.kind === 'info') toast.info(aiFb.message)
          else toast.warning(aiFb.message)
        }
        if ((res.aiTrigger?.coinCost || 0) > 0) {
          notifyEconomyChanged()
        }
        void load(0)
      } else {
        toast.info(t.posted, 4200)
      }
      request.current = { fingerprint: '', id: '' }
    } catch (e) {
      powRef.current?.reset()
      if (e instanceof ApiError && isPowErrorCode(e.code)) {
        toast.error(translatePowError(language, e.code))
      } else {
        toast.error(e instanceof ApiError && e.code === 'rate_limited' ? t.rate : t.failed)
      }
    } finally {
      setSending(false)
    }
  }

  function insertEmoji(value: string) {
    const current = composerInputRef.current
    if (!current) return
    const { start, end } = selection.current
    const safeStart = Math.min(start, body.length)
    const safeEnd = Math.min(end, body.length)
    const next = body.slice(0, safeStart) + value + body.slice(safeEnd)
    if ([...next].length > 1000) {
      toast.error(t.invalidBody)
      return
    }
    setBody(next)
    const caret = safeStart + value.length
    selection.current = { start: caret, end: caret }
    setEmojiOpen(false)
    requestAnimationFrame(() => {
      current.focus()
      current.setSelectionRange(caret, caret)
    })
  }

  const [dismissedGbAiIds, setDismissedGbAiIds] = useState<Record<string, true>>({})
  const handleDismissGbAi = useCallback((id: string) => {
    setDismissedGbAiIds((prev) => ({ ...prev, [id]: true }))
  }, [])

  const pendingGbAi = useMemo(
    () => messages.map(m => m.aiPending).filter((x): x is PendingAiInvocation => Boolean(x)),
    [messages],
  )
  const handleGbAiResolved = useCallback(() => {
    void load(0)
    void refreshUnread()
    notifyEconomyChanged()
  }, [refreshUnread])

  useAiInvocationPoller(pendingGbAi, language, handleGbAiResolved, ecoSym)

  const renderCard = (msg: PublicMessage, idx: number) => {
    const formatted = messageTime.format(new Date(msg.createdAt))
    return (
      <article
        key={msg.id}
        id={`gb-${msg.id}`}
        className={['gb-entry', getFloorStyleClass(msg.floorStyle)].filter(Boolean).join(' ')}
      >
        <header className="gb-entry-head">
          <UserCardTrigger
            language={language}
            onOpenChange={open => {
              cardHoverPauseRef.current = open
            }}
            user={{
              kind: 'visitor',
              handle: msg.name,
              displayName: msg.name,
              avatarUrl: msg.avatarUrl,
              avatarFrame: msg.avatarFrame,
              seed: msg.seed,
            }}
          >
            <Link
              to={`/u/${encodeURIComponent(msg.name)}`}
              className="gb-entry-author"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <div className="gb-entry-avatar">
                <GuestbookAvatar seed={msg.seed} avatarUrl={msg.avatarUrl} frame={msg.avatarFrame} size={32} />
              </div>
              <div className="gb-entry-meta">
                <StyledUserName name={msg.name} nameStyle={msg.nameStyle} as="strong" className="gb-entry-name" />
                <time className="gb-entry-time" dateTime={msg.createdAt}>
                  {formatted}
                </time>
              </div>
            </Link>
          </UserCardTrigger>
          <span className="gb-entry-serial" aria-hidden="true">
            #{String(idx + 1).padStart(2, '0')}
          </span>
        </header>
        <p className="gb-entry-body">{renderTextWithSwissEmojis(msg.body, language)}</p>
        {msg.aiPending && !dismissedGbAiIds[msg.aiPending.id] ? (
          <AiThinkingCard
            invocation={msg.aiPending}
            language={language}
            variant="guestbook"
            symbol={ecoSym}
            onDismiss={handleDismissGbAi}
          />
        ) : msg.aiReply ? (
          <div className="gb-ai-reply">
            <div className="gb-ai-reply-head">
              <UserCardTrigger
                language={language}
                user={{
                  kind: 'member',
                  handle: 'ai',
                  displayName: msg.aiReply.displayName,
                  role: 'ai',
                  seed: 'system-ai-assistant',
                }}
              >
                <Link
                  to="/u/ai"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', color: 'inherit' }}
                >
                  <AiAssistantAvatar size={20} />
                  <strong className="gb-ai-reply-name">{msg.aiReply.displayName}</strong>
                </Link>
              </UserCardTrigger>
              <RoleBadge role="ai" language={language} compact />
              {msg.aiReply.model && <span className="ai-model-chip">{msg.aiReply.model}</span>}
            </div>
            <div
              className="gb-ai-reply-body md-prose md-prose-comment"
              dangerouslySetInnerHTML={{ __html: hydrateSwissEmojisInHtml(msg.aiReply.bodyHtml, language) }}
            />
          </div>
        ) : null}
      </article>
    )
  }

  const markManualScroll = () => {
    manualPauseUntilRef.current = performance.now() + 4500
  }

  const closeComposer = () => {
    setEmojiOpen(false)
    setComposerOpen(false)
  }

  return (
    <div className="gb-canvas">
      {/* Crisp 44px top architectural hairline bar */}
      <div className="gb-topbar">
        <span className="gb-topbar-count">
          {messages.length > 0 ? t.streamCount(messages.length, hasMore) : '—'}
        </span>
        <button
          type="button"
          className="gb-write-trigger"
          onClick={() => setComposerOpen(true)}
          tabIndex={active ? 0 : -1}
        >
          <PlusIcon size={12} strokeWidth={2.1} />
          <span>{writeLabel}</span>
        </button>
      </div>

      {/* Full-width frameless drifting masonry waterfall (zero card shadows, zero scroll toggle bar) */}
      <div className="gb-waterfall-wrap">
        {messages.length > 0 && (
          <div
            ref={viewportRef}
            className="gb-stream-viewport"
            aria-live="polite"
            onPointerEnter={e => {
              if (e.pointerType === 'mouse') hoverPauseRef.current = true
            }}
            onPointerLeave={e => {
              if (e.pointerType === 'mouse') hoverPauseRef.current = false
            }}
            onFocus={() => {
              focusPauseRef.current = true
            }}
            onBlur={() => {
              focusPauseRef.current = false
            }}
            onWheel={markManualScroll}
            onTouchStart={markManualScroll}
            onScroll={e => {
              const el = e.currentTarget
              if (el.scrollHeight - el.clientHeight - el.scrollTop <= 320) {
                loadMoreRef.current()
              }
            }}
          >
            <div className="gb-masonry">
              {columns.map((col, colIdx) => (
                <div key={colIdx} className="gb-masonry-col">
                  {col.map(({ msg, idx }) => renderCard(msg, idx))}
                </div>
              ))}
            </div>

            {hasMore && !loadError && (
              <div className="gb-more-wrap">
                <button
                  type="button"
                  className="ps-btn-glass gb-more-btn"
                  disabled={loading}
                  onClick={() => void load(nextOffset.current)}
                  tabIndex={active ? 0 : -1}
                >
                  {loading ? t.loading : t.loadMore}
                </button>
              </div>
            )}
          </div>
        )}

        {loading && messages.length === 0 && (
          <p className="gb-state" role="status">
            {t.loading}
          </p>
        )}

        {!loading && !loadError && messages.length === 0 && (
          <div className="gb-state">
            <span className="gb-state-orb" aria-hidden="true" />
            <p>{t.empty}</p>
          </div>
        )}

        {loadError && (
          <div className="gb-error-card" role="alert">
            <p>{t.loadFailed}</p>
            <button
              type="button"
              className="ps-btn-glass"
              onClick={() => void load(messages.length > 0 ? nextOffset.current : 0)}
              tabIndex={active ? 0 : -1}
            >
              {t.retry}
            </button>
          </div>
        )}
      </div>

      {/* Compact on-demand frosted composer dialog (rr-block protected) */}
      <dialog
        ref={dialogRef}
        className="ps-dialog gb-composer-dialog rr-block"
        aria-labelledby="gb-composer-heading"
        onCancel={e => {
          if (emojiOpen) {
            e.preventDefault()
            setEmojiOpen(false)
            emojiButtonRef.current?.focus()
          } else {
            setComposerOpen(false)
          }
        }}
        onClick={e => {
          if (e.target === dialogRef.current) closeComposer()
        }}
      >
        <form ref={formRef} className="gb-composer-inner" onSubmit={submit} noValidate>
          <header className="gb-desk-head">
            <div className="gb-desk-author">
              <div className="gb-avatar-ring">
                <GuestbookAvatar
                  seed={effectiveSeed}
                  avatarUrl={user ? user.avatarUrl || null : avatarUrl}
                  frame={user?.avatarFrame}
                  size={36}
                />
              </div>
              <div className="gb-desk-title">
                <h2 id="gb-composer-heading">{t.composerTitle}</h2>
                <p>
                  {user
                    ? isStaffUser
                      ? sc.staffInstant
                      : t.review
                    : profileState
                      ? t[profileState]
                      : t.review}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="ps-dialog-close"
              onClick={closeComposer}
              aria-label={t.close}
            >
              <CloseIcon size={14} />
            </button>
          </header>

          <div className="gb-fields">
            {user ? (
              <div className="gb-signed-identity">
                <div className="gb-signed-row">
                  <strong className="gb-signed-name">{effectiveName}</strong>
                  <RoleBadge role={user.role} language={language} compact />
                  {user.uid ? (
                    <UidBadge
                      uid={user.uid}
                      isVanity={user.isVanityUid}
                      size="sm"
                      language={language}
                    />
                  ) : null}
                </div>
                <div className="gb-signed-sub">
                  <span>@{user.username}</span>
                  <span aria-hidden="true">·</span>
                  <span>{sc.memberUsing}</span>
                </div>
              </div>
            ) : (
              <>
                <div className="gb-guest-auth-bar">
                  <span className="gb-guest-auth-hint">{sc.guestHint}</span>
                  <button
                    type="button"
                    className="gb-guest-auth-btn"
                    onClick={() => {
                      closeComposer()
                      openAuthModal('login')
                    }}
                  >
                    <UserIcon size={12} />
                    <span>{sc.signInBtn}</span>
                  </button>
                </div>
                <div className="gb-fields-row">
                  <label className="gb-field">
                    <span className="gb-field-label">
                      {t.nameLabel} <i aria-hidden="true">*</i>
                    </span>
                    <input
                      ref={nameInputRef}
                      type="text"
                      name="name"
                      className="gb-input"
                      value={name}
                      placeholder={t.namePlaceholder}
                      maxLength={40}
                      autoComplete="nickname"
                      onChange={e => {
                        handTyped.current = Boolean(e.target.value.trim())
                        setName(e.target.value)
                      }}
                    />
                  </label>

                  <label className="gb-field">
                    <span className="gb-field-label">{t.emailLabel}</span>
                    <input
                      ref={emailInputRef}
                      type="email"
                      name="email"
                      className="gb-input"
                      value={email}
                      placeholder={t.emailPlaceholder}
                      autoComplete="email"
                      onChange={e => setEmail(e.target.value)}
                    />
                  </label>
                </div>
              </>
            )}

            <div className="gb-field">
              <div className="gb-field-head">
                <label htmlFor="gb-wall-body" className="gb-field-label">
                  {t.bodyLabel} <i aria-hidden="true">*</i>
                </label>
                {bodyCount > 0 && (
                  <span className={`gb-count${overLimit ? ' is-over' : ''}`}>
                    {bodyCount} / 1000
                  </span>
                )}
              </div>

              <div className={`gb-editor-well${overLimit ? ' is-over' : ''}`}>
                <textarea
                  ref={composerInputRef}
                  id="gb-wall-body"
                  name="body"
                  className="gb-textarea"
                  rows={4}
                  value={body}
                  placeholder={t.placeholder}
                  onChange={e => {
                    setBody(e.target.value)
                    selection.current = {
                      start: e.target.selectionStart ?? e.target.value.length,
                      end: e.target.selectionEnd ?? e.target.value.length,
                    }
                  }}
                  onSelect={e => {
                    selection.current = {
                      start: e.currentTarget.selectionStart ?? body.length,
                      end: e.currentTarget.selectionEnd ?? body.length,
                    }
                  }}
                  onKeyDown={e => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !sending) {
                      e.preventDefault()
                      formRef.current?.requestSubmit()
                    }
                  }}
                />

                <div className="gb-toolbar">
                  <div className="gb-emoji-wrap">
                    <button
                      ref={emojiButtonRef}
                      type="button"
                      className={`gb-icon-btn${emojiOpen ? ' is-open' : ''}`}
                      onClick={() => setEmojiOpen(v => !v)}
                      aria-label={t.emoji}
                      aria-expanded={emojiOpen}
                      title={t.emoji}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="square"
                        aria-hidden="true"
                      >
                        <rect x="1.5" y="1.5" width="13" height="13" />
                        <path d="M5.5 6v.5M10.5 6v.5M5 10.2c.9.9 2 .3 3 .3s2.1.6 3-.3" />
                      </svg>
                    </button>

                    {emojiOpen && (
                      <div ref={emojiBoxRef} className="gb-emoji-layer">
                        <EmojiPicker language={language} onSelect={insertEmoji} />
                      </div>
                    )}
                    {aiConfig?.scenes.guestbook && (
                      <button
                        type="button"
                        className="gb-ai-btn ai-quick-btn"
                        title={
                          !user
                            ? aiCopy.quickBtnLoginTip
                            : aiConfig.coinCost > 0
                              ? aiCopy.quickBtnTipPaid(aiConfig.displayName, aiConfig.coinCost, ecoSym)
                              : aiCopy.quickBtnTipFree(aiConfig.displayName)
                        }
                        onClick={() => {
                          if (!user) {
                            toast.info(aiCopy.quickBtnLoginTip)
                            openAuthModal('login')
                            return
                          }
                          insertEmoji('@ai ')
                        }}
                      >
                        <AiAssistantIcon size={13} />
                        <span>{aiCopy.quickBtn}</span>
                      </button>
                    )}
                  </div>

                  <div className="gb-toolbar-right">
                    <span className="gb-shortcut" aria-hidden="true">
                      {t.shortcutHint}
                    </span>
                    <button
                      type="submit"
                      className="ps-btn-primary gb-submit"
                      disabled={sending}
                    >
                      {sending ? t.sending : t.submit}
                    </button>
                  </div>
                </div>
              </div>

              {powRequired && (
                <div style={{ marginTop: 10 }}>
                  <SwissPowCaptcha
                    ref={powRef}
                    scope="guestbook"
                    lang={language}
                    compact
                    disabled={sending}
                    highlighted={powHighlight}
                    onTokenChange={setPowToken}
                  />
                </div>
              )}
            </div>
          </div>
        </form>
      </dialog>
    </div>
  )
}
