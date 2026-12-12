/**
 * Server-side 10-language localization & WYSIWYG CSV formatting for the Shanshi Economy ledger.
 * Shared across personal ledger API/CSV and admin ledger API/CSV so webpage tables and exported
 * CSV files match identically in every supported language.
 */
import { detectRequestLanguage, isSupportedLanguage, resolveLanguageTag } from './lang.mjs';

export function resolveLedgerLang(req, url, fallback = 'en') {
  const rawQuery = url?.searchParams?.get('lang');
  if (rawQuery) {
    const trimmed = String(rawQuery).trim();
    if (isSupportedLanguage(trimmed)) return trimmed;
    const tag = resolveLanguageTag(trimmed);
    if (tag) return tag;
  }
  return detectRequestLanguage(req, { fallback });
}

export function formatLedgerTime(isoString, timezone = 'Asia/Shanghai') {
  const raw = String(isoString || '').trim();
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    return raw.slice(0, 16).replace('T', ' ');
  }
  const formatWithTz = (tz) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const hour = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}`;
  };
  try {
    return formatWithTz(timezone || 'Asia/Shanghai');
  } catch {
    try {
      return formatWithTz('UTC');
    } catch {
      return raw.slice(0, 16).replace('T', ' ');
    }
  }
}

export function formatAbsoluteRefUrl(refUrl, siteUrl = 'https://example.com') {
  const raw = String(refUrl || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const base = String(siteUrl || 'https://example.com').replace(/\/+$/, '');
  return `${base}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function escapeCsvCell(val, { numeric = false } = {}) {
  if (val === null || val === undefined) return '';
  if (numeric) {
    const n = Number(val);
    return Number.isFinite(n) ? String(n) : '';
  }
  let s = String(val);
  // Prevent CSV spreadsheet formula injection on text fields
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function getPersonalLedgerCsvHeaders(lang, symbol = 'SS') {
  const s = symbol || 'SS';
  switch (lang) {
    case 'zh':
      return ['时间', '类型', '事由与关联', `变动 (${s})`, `余额 (${s})`, '业务分类', '对手方', '关联链接'];
    case 'zh-TW':
      return ['時間', '類型', '事由與關聯', `變動 (${s})`, `餘額 (${s})`, '業務分類', '對手方', '關聯連結'];
    case 'ja':
      return ['日時', '種別', '事由・関連', `変動 (${s})`, `残高 (${s})`, 'カテゴリ', '相手', '関連リンク'];
    case 'ko':
      return ['시간', '유형', '사유 및 연관', `변동 (${s})`, `잔액 (${s})`, '카테고리', '상대방', '연관 링크'];
    case 'ru':
      return ['Время', 'Тип', 'Описание', `Изменение (${s})`, `Баланс (${s})`, 'Категория', 'Контрагент', 'Ссылка'];
    case 'fr':
      return ['Date', 'Type', 'Description', `Variation (${s})`, `Solde (${s})`, 'Catégorie', 'Contrepartie', 'Lien'];
    case 'de':
      return ['Zeit', 'Typ', 'Beschreibung', `Änderung (${s})`, `Saldo (${s})`, 'Kategorie', 'Gegenpartei', 'Link'];
    case 'es':
      return ['Fecha', 'Tipo', 'Descripción', `Cambio (${s})`, `Saldo (${s})`, 'Categoría', 'Contraparte', 'Enlace'];
    case 'pt':
      return ['Data', 'Tipo', 'Descrição', `Variação (${s})`, `Saldo (${s})`, 'Categoria', 'Contraparte', 'Link'];
    case 'en':
    default:
      return ['Time', 'Type', 'Description', `Delta (${s})`, `Balance (${s})`, 'Category', 'Counterparty', 'Source Link'];
  }
}

export function getAdminLedgerCsvHeaders(lang, symbol = 'SS') {
  const s = symbol || 'SS';
  switch (lang) {
    case 'zh':
      return ['时间', '用户', '类型', '说明', `变动 (${s})`, `结余 (${s})`, '业务分类', '用户名', 'UID', '关联链接'];
    case 'zh-TW':
      return ['時間', '用戶', '類型', '說明', `變動 (${s})`, `結餘 (${s})`, '業務分類', '用戶名', 'UID', '關聯連結'];
    case 'ja':
      return ['日時', 'ユーザー', '種別', '説明', `変動 (${s})`, `残高 (${s})`, 'カテゴリ', 'ユーザー名', 'UID', '関連リンク'];
    case 'ko':
      return ['시간', '사용자', '유형', '설명', `변동 (${s})`, `잔액 (${s})`, '카테고리', '사용자명', 'UID', '연관 링크'];
    case 'ru':
      return ['Время', 'Пользователь', 'Тип', 'Описание', `Изменение (${s})`, `Баланс (${s})`, 'Категория', 'Логин', 'UID', 'Ссылка'];
    case 'fr':
      return ['Date', 'Utilisateur', 'Type', 'Description', `Variation (${s})`, `Solde (${s})`, 'Catégorie', 'Identifiant', 'UID', 'Lien'];
    case 'de':
      return ['Zeit', 'Benutzer', 'Typ', 'Beschreibung', `Änderung (${s})`, `Saldo (${s})`, 'Kategorie', 'Benutzername', 'UID', 'Link'];
    case 'es':
      return ['Fecha', 'Usuario', 'Tipo', 'Descripción', `Cambio (${s})`, `Saldo (${s})`, 'Categoría', 'Nombre de usuario', 'UID', 'Enlace'];
    case 'pt':
      return ['Data', 'Usuário', 'Tipo', 'Descrição', `Variação (${s})`, `Saldo (${s})`, 'Categoria', 'Nome de usuário', 'UID', 'Link'];
    case 'en':
    default:
      return ['Time', 'User', 'Type', 'Description', `Delta (${s})`, `Balance (${s})`, 'Category', 'Username', 'UID', 'Source Link'];
  }
}

export const CATEGORY_LABELS = {
  zh: {
    checkin_bonus: '签到与激活',
    content_interact: '创作与互动',
    tip_bounty: '打赏与悬赏',
    resource_unlock: '资源解锁',
    upgrade_item: '晋阶与权益',
    market_shop: '市集道具',
    medals: '勋章铸造',
    uid_market: '靓号购置',
    arcade_game: '山石游艺',
    governance_adjust: '冲正与调账',
  },
  'zh-TW': {
    checkin_bonus: '簽到與啟用',
    content_interact: '創作與互動',
    tip_bounty: '打賞與懸賞',
    resource_unlock: '資源解鎖',
    upgrade_item: '晉階與權益',
    market_shop: '市集道具',
    medals: '勳章鑄造',
    uid_market: '靚號購置',
    arcade_game: '山石遊藝',
    governance_adjust: '沖正與調帳',
  },
  en: {
    checkin_bonus: 'Check-In & Bonus',
    content_interact: 'Creation & Replies',
    tip_bounty: 'Tips & Bounties',
    resource_unlock: 'Resource Unlocks',
    upgrade_item: 'Ascension & Perks',
    market_shop: 'Market Items',
    medals: 'Medals',
    uid_market: 'Vanity UID',
    arcade_game: 'Arcade',
    governance_adjust: 'Clawback & Adjust',
  },
  ja: {
    checkin_bonus: 'チェックイン・特典',
    content_interact: '投稿・交流',
    tip_bounty: '投げ銭・懸賞',
    resource_unlock: 'リソース解放',
    upgrade_item: '昇格・特典',
    market_shop: '市集アイテム',
    medals: '勲章鋳造',
    uid_market: 'UID 良番購入',
    arcade_game: '山石遊技',
    governance_adjust: '調整・取消',
  },
  ko: {
    checkin_bonus: '출석 및 보너스',
    content_interact: '콘텐츠 및 소통',
    tip_bounty: '후원 및 현상금',
    resource_unlock: '리소스 잠금 해제',
    upgrade_item: '승급 및 혜택',
    market_shop: '마켓 아이템',
    medals: '훈장 주조',
    uid_market: 'UID 번호 구매',
    arcade_game: '산석 아케이드',
    governance_adjust: '회수 및 조정',
  },
  ru: {
    checkin_bonus: 'Отметки и бонусы',
    content_interact: 'Публикации и ответы',
    tip_bounty: 'Чаевые и награды',
    resource_unlock: 'Открытие материалов',
    upgrade_item: 'Уровни и привилегии',
    market_shop: 'Товары рынка',
    medals: 'Чеканка медалей',
    uid_market: 'Красивые UID',
    arcade_game: 'Аркада',
    governance_adjust: 'Корректировки',
  },
  fr: {
    checkin_bonus: 'Pointage & Bonus',
    content_interact: 'Création & Échanges',
    tip_bounty: 'Pourboires & Primes',
    resource_unlock: 'Déblocages',
    upgrade_item: 'Rangs & Avantages',
    market_shop: 'Objets boutique',
    medals: 'Médailles',
    uid_market: 'UID rares',
    arcade_game: 'Arcade',
    governance_adjust: 'Régularisations',
  },
  de: {
    checkin_bonus: 'Check-in & Bonus',
    content_interact: 'Beiträge & Antworten',
    tip_bounty: 'Trinkgeld & Kopfgeld',
    resource_unlock: 'Freischaltungen',
    upgrade_item: 'Aufstieg & Vorteile',
    market_shop: 'Shop-Artikel',
    medals: 'Medaillen',
    uid_market: 'Wunsch-UID',
    arcade_game: 'Arcade',
    governance_adjust: 'Korrekturen',
  },
  es: {
    checkin_bonus: 'Registro y Bonos',
    content_interact: 'Creación y Respuestas',
    tip_bounty: 'Propinas y Recompensas',
    resource_unlock: 'Desbloqueos',
    upgrade_item: 'Ascenso y Ventajas',
    market_shop: 'Artículos de tienda',
    medals: 'Medallas',
    uid_market: 'UID especiales',
    arcade_game: 'Arcade',
    governance_adjust: 'Ajustes y Retiros',
  },
  pt: {
    checkin_bonus: 'Check-in e Bônus',
    content_interact: 'Criação e Interação',
    tip_bounty: 'Gorjetas e Recompensas',
    resource_unlock: 'Desbloqueios',
    upgrade_item: 'Ascensão e Benefícios',
    market_shop: 'Itens da loja',
    medals: 'Medalhas',
    uid_market: 'UIDs especiais',
    arcade_game: 'Arcade',
    governance_adjust: 'Ajustes e Estornos',
  },
};

export const KIND_LABELS = {
  zh: {
    register_bonus: '激活欢迎礼',
    genesis_airdrop: '创世回馈',
    daily_checkin: '每日签到',
    makeup_checkin_reward: '补签奖励',
    makeup_checkin_cost: '补签石消耗',
    invite_inviter: '邀请好友奖',
    invite_invitee: '受邀注册礼',
    post_comment: '博客评论',
    circle_thread: '论坛发帖',
    circle_reply: '论坛回帖',
    reply_received: '获回复互动',
    reaction_received: '作品获赞',
    qa_accepted: '最佳答案',
    thread_featured: '主题加精',
    guestbook_post: '留言墙签名',
    tip_sent: '赠出山石',
    tip_received: '收到赠石',
    bounty_lock: '问答设悬赏',
    bounty_add: '追加悬赏',
    bounty_won: '赢得悬赏',
    bounty_refund: '悬赏退回',
    resource_unlock_spend: '解锁资源帖',
    resource_unlock_earn: '资源解锁收益',
    level_up: '铸印晋阶',
    bump_thread: '擦亮顶帖',
    highlight_thread: '朱砂高亮卡',
    custom_seal: '自定义印章',
    redeem_invite_quota: '兑换邀请名额',
    redeem_circle_quota: '兑换建版额度',
    change_username: '修改用户名',
    ai_invoke_cost: '@AI 助手提问',
    ai_invoke_refund: '@AI 提问退款',
    weekly_quest: '每周任务奖励',
    onboarding_quest: '新手启程任务',
    onboarding_complete: '新手毕业大礼',
    shop_purchase: '市集道具',
    frame_purchase: '头像标框',
    cosmetic_purchase: '风尚装扮',
    style_bundle_refund: '套装折算返还',
    redeem_medal_slot: '勋章槽位扩容',
    medal_purchase: '勋章铸造',
    uid_purchase: '购置靓号',
    game_quarry_bet: '采石盲盒投入',
    game_quarry_win: '采石盲盒收获',
    game_codebreaker_bet: '密码破译入场',
    game_codebreaker_win: '密码破译奖励',
    game_mines_bet: '山石探矿投入',
    game_mines_win: '山石探矿提石',
    game_wheel_bet: '大转盘投入',
    game_wheel_win: '大转盘派奖',
    game_blackjack_bet: '二十一点投入',
    game_blackjack_win: '二十一点获胜',
    game_blackjack_push: '二十一点退本',
    game_hilo_bet: '高低牌链投入',
    game_hilo_win: '高低牌链提石',
    clawback: '奖励冲正',
    admin_adjust: '站长调账',
  },
  'zh-TW': {
    register_bonus: '啟用歡迎禮',
    genesis_airdrop: '創世回饋',
    daily_checkin: '每日簽到',
    makeup_checkin_reward: '補簽獎勵',
    makeup_checkin_cost: '補簽石消耗',
    invite_inviter: '邀請好友獎',
    invite_invitee: '受邀註冊禮',
    post_comment: '部落格評論',
    circle_thread: '論壇發帖',
    circle_reply: '論壇回帖',
    reply_received: '獲回覆互動',
    reaction_received: '作品獲讚',
    qa_accepted: '最佳答案',
    thread_featured: '主題加精',
    guestbook_post: '留言牆簽名',
    tip_sent: '贈出山石',
    tip_received: '收到贈石',
    bounty_lock: '問答設懸賞',
    bounty_add: '追加懸賞',
    bounty_won: '贏得懸賞',
    bounty_refund: '懸賞退回',
    resource_unlock_spend: '解鎖資源帖',
    resource_unlock_earn: '資源解鎖收益',
    level_up: '鑄印晉階',
    bump_thread: '擦亮頂帖',
    highlight_thread: '朱砂高亮卡',
    custom_seal: '自訂印章',
    redeem_invite_quota: '兌換邀請名額',
    redeem_circle_quota: '兌換建版額度',
    change_username: '修改用戶名',
    ai_invoke_cost: '@AI 助手提問',
    ai_invoke_refund: '@AI 提問退款',
    weekly_quest: '每週任務獎勵',
    onboarding_quest: '新手啟程任務',
    onboarding_complete: '新手畢業大禮',
    shop_purchase: '市集道具',
    frame_purchase: '頭像標框',
    cosmetic_purchase: '風尚裝扮',
    style_bundle_refund: '套裝折算返還',
    redeem_medal_slot: '勳章槽位擴容',
    medal_purchase: '勳章鑄造',
    uid_purchase: '購置靚號',
    game_quarry_bet: '採石盲盒投入',
    game_quarry_win: '採石盲盒收穫',
    game_codebreaker_bet: '密碼破譯入場',
    game_codebreaker_win: '密碼破譯獎勵',
    game_mines_bet: '山石探礦投入',
    game_mines_win: '山石探礦提石',
    game_wheel_bet: '大轉盤投入',
    game_wheel_win: '大轉盤派獎',
    game_blackjack_bet: '二十一點投入',
    game_blackjack_win: '二十一點獲勝',
    game_blackjack_push: '二十一點退本',
    game_hilo_bet: '高低牌鏈投入',
    game_hilo_win: '高低牌鏈提石',
    clawback: '獎勵沖正',
    admin_adjust: '站長調帳',
  },
  en: {
    register_bonus: 'Welcome Bonus',
    genesis_airdrop: 'Genesis Grant',
    daily_checkin: 'Daily Check-In',
    makeup_checkin_reward: 'Makeup Reward',
    makeup_checkin_cost: 'Makeup Stone',
    invite_inviter: 'Invite Bonus',
    invite_invitee: 'Invited Gift',
    post_comment: 'Blog Comment',
    circle_thread: 'Forum Thread',
    circle_reply: 'Forum Reply',
    reply_received: 'Reply Received',
    reaction_received: 'Reaction Received',
    qa_accepted: 'Best Answer',
    thread_featured: 'Featured Thread',
    guestbook_post: 'Guestbook Post',
    tip_sent: 'Tip Sent',
    tip_received: 'Tip Received',
    bounty_lock: 'Bounty Escrow',
    bounty_add: 'Bounty Added',
    bounty_won: 'Bounty Won',
    bounty_refund: 'Bounty Refund',
    resource_unlock_spend: 'Resource Unlock',
    resource_unlock_earn: 'Unlock Revenue',
    level_up: 'Tier Ascension',
    bump_thread: 'Bump Thread',
    highlight_thread: 'Highlight Card',
    custom_seal: 'Custom Seal',
    redeem_invite_quota: 'Invite Quota',
    redeem_circle_quota: 'Board Quota',
    change_username: 'Username Change',
    ai_invoke_cost: '@AI Assistant Query',
    ai_invoke_refund: '@AI Query Refund',
    weekly_quest: 'Weekly Quest Reward',
    onboarding_quest: 'Onboarding Quest',
    onboarding_complete: 'Onboarding Graduation',
    shop_purchase: 'Market Item',
    frame_purchase: 'Avatar Frame',
    cosmetic_purchase: 'Style Cosmetic',
    style_bundle_refund: 'Set Duplicate Refund',
    redeem_medal_slot: 'Medal Slot Upgrade',
    medal_purchase: 'Medal Forge',
    uid_purchase: 'Vanity UID',
    game_quarry_bet: 'Quarry Draw',
    game_quarry_win: 'Quarry Reward',
    game_codebreaker_bet: 'Codebreaker Entry',
    game_codebreaker_win: 'Codebreaker Win',
    game_mines_bet: 'Mines Entry',
    game_mines_win: 'Mines Cashout',
    game_wheel_bet: 'Fortune Wheel Spin',
    game_wheel_win: 'Fortune Wheel Prize',
    game_blackjack_bet: 'Blackjack Stake',
    game_blackjack_win: 'Blackjack Win',
    game_blackjack_push: 'Blackjack Push',
    game_hilo_bet: 'Hi-Lo Entry',
    game_hilo_win: 'Hi-Lo Cashout',
    clawback: 'Clawback',
    admin_adjust: 'Admin Adjust',
  },
  ja: {
    register_bonus: '登録ウェルカム特典',
    genesis_airdrop: '創世還元',
    daily_checkin: '毎日のチェックイン',
    makeup_checkin_reward: '補填チェックイン報酬',
    makeup_checkin_cost: '補填コスト',
    invite_inviter: '招待報酬',
    invite_invitee: '被招待特典',
    post_comment: 'ブログコメント',
    circle_thread: 'フォーラム投稿',
    circle_reply: 'フォーラム返信',
    reply_received: '返信受取',
    reaction_received: 'リアクション獲得',
    qa_accepted: 'ベストアンサー',
    thread_featured: 'おすすめスレッド',
    guestbook_post: 'ゲストブック投稿',
    tip_sent: '投げ銭送付',
    tip_received: '投げ銭受取',
    bounty_lock: '懸賞ロック',
    bounty_add: '懸賞追加',
    bounty_won: '懸賞獲得',
    bounty_refund: '懸賞返還',
    resource_unlock_spend: 'リソース解放',
    resource_unlock_earn: '解放収益',
    level_up: '等級昇格',
    bump_thread: 'スレッド押し上げ',
    highlight_thread: '朱砂ハイライト',
    custom_seal: 'カスタム印章',
    redeem_invite_quota: '招待枠交換',
    redeem_circle_quota: 'ボード枠交換',
    change_username: 'ユーザー名変更',
    ai_invoke_cost: '@AI アシスタント利用',
    ai_invoke_refund: '@AI 利用返金',
    weekly_quest: '週間クエスト報酬',
    onboarding_quest: '初心者クエスト',
    onboarding_complete: '初心者卒業特典',
    shop_purchase: '市集アイテム',
    frame_purchase: 'アバター枠',
    cosmetic_purchase: 'スタイル装飾',
    style_bundle_refund: 'セット重複還元',
    redeem_medal_slot: '勲章枠拡張',
    medal_purchase: '勲章鋳造',
    uid_purchase: 'UID 良番購入',
    game_quarry_bet: '採石ボックス投入',
    game_quarry_win: '採石ボックス獲得',
    game_codebreaker_bet: '暗号解読参加',
    game_codebreaker_win: '暗号解読報酬',
    game_mines_bet: '採鉱ゲーム投入',
    game_mines_win: '採鉱ゲーム獲得',
    game_wheel_bet: 'ルーレット投入',
    game_wheel_win: 'ルーレット獲得',
    game_blackjack_bet: 'ブラックジャック投入',
    game_blackjack_win: 'ブラックジャック勝利',
    game_blackjack_push: 'ブラックジャック引分',
    game_hilo_bet: 'ハイロー投入',
    game_hilo_win: 'ハイロー精算',
    clawback: '報酬取消',
    admin_adjust: '管理者調整',
  },
  ko: {
    register_bonus: '가입 환영 보너스',
    genesis_airdrop: '제네시스 보너스',
    daily_checkin: '일일 출석',
    makeup_checkin_reward: '보충 출석 보상',
    makeup_checkin_cost: '보충 출석 비용',
    invite_inviter: '초대 보상',
    invite_invitee: '초대 가입 선물',
    post_comment: '블로그 댓글',
    circle_thread: '포럼 게시글',
    circle_reply: '포럼 답글',
    reply_received: '답글 수신',
    reaction_received: '공감 획득',
    qa_accepted: '베스트 답변',
    thread_featured: '추천 게시글',
    guestbook_post: '방명록 작성',
    tip_sent: '후원 보냄',
    tip_received: '후원 받음',
    bounty_lock: '현상금 예치',
    bounty_add: '현상금 추가',
    bounty_won: '현상금 획득',
    bounty_refund: '현상금 환불',
    resource_unlock_spend: '리소스 해제',
    resource_unlock_earn: '리소스 수익',
    level_up: '등급 승급',
    bump_thread: '게시글 끌어올리기',
    highlight_thread: '하이라이트 카드',
    custom_seal: '맞춤 인장',
    redeem_invite_quota: '초대 한도 교환',
    redeem_circle_quota: '게시판 한도 교환',
    change_username: '사용자명 변경',
    ai_invoke_cost: '@AI 어시스턴트 호출',
    ai_invoke_refund: '@AI 호출 환불',
    weekly_quest: '주간 퀘스트 보상',
    onboarding_quest: '초보자 퀘스트',
    onboarding_complete: '초보자 졸업 보상',
    shop_purchase: '마켓 아이템',
    frame_purchase: '아바타 프레임',
    cosmetic_purchase: '스타일 꾸미기',
    style_bundle_refund: '세트 중복 환급',
    redeem_medal_slot: '훈장 슬롯 확장',
    medal_purchase: '훈장 주조',
    uid_purchase: 'UID 번호 구매',
    game_quarry_bet: '채석 박스 참여',
    game_quarry_win: '채석 박스 보상',
    game_codebreaker_bet: '암호 해독 참가',
    game_codebreaker_win: '암호 해독 보상',
    game_mines_bet: '광산 탐사 참여',
    game_mines_win: '광산 탐사 정산',
    game_wheel_bet: '행운 룰렛 참여',
    game_wheel_win: '행운 룰렛 보상',
    game_blackjack_bet: '블랙잭 베팅',
    game_blackjack_win: '블랙잭 승리',
    game_blackjack_push: '블랙잭 무승부 환급',
    game_hilo_bet: '하이로우 참여',
    game_hilo_win: '하이로우 정산',
    clawback: '보상 회수',
    admin_adjust: '관리자 조정',
  },
  ru: {
    register_bonus: 'Приветственный бонус',
    genesis_airdrop: 'Стартовое начисление',
    daily_checkin: 'Ежедневная отметка',
    makeup_checkin_reward: 'Награда за восстановление',
    makeup_checkin_cost: 'Оплата восстановления',
    invite_inviter: 'Бонус за приглашение',
    invite_invitee: 'Подарок приглашённому',
    post_comment: 'Комментарий в блоге',
    circle_thread: 'Тема на форуме',
    circle_reply: 'Ответ на форуме',
    reply_received: 'Получен ответ',
    reaction_received: 'Получена реакция',
    qa_accepted: 'Лучший ответ',
    thread_featured: 'Избранная тема',
    guestbook_post: 'Запись в гостевой',
    tip_sent: 'Отправлен донат',
    tip_received: 'Получен донат',
    bounty_lock: 'Залог награды',
    bounty_add: 'Увеличение награды',
    bounty_won: 'Выигрыш награды',
    bounty_refund: 'Возврат награды',
    resource_unlock_spend: 'Открытие материала',
    resource_unlock_earn: 'Доход от материала',
    level_up: 'Повышение уровня',
    bump_thread: 'Поднятие темы',
    highlight_thread: 'Выделение темы',
    custom_seal: 'Личная печать',
    redeem_invite_quota: 'Квота приглашений',
    redeem_circle_quota: 'Квота разделов',
    change_username: 'Смена логина',
    ai_invoke_cost: 'Запрос @AI',
    ai_invoke_refund: 'Возврат за @AI',
    weekly_quest: 'Награда за квест недели',
    onboarding_quest: 'Задание новичка',
    onboarding_complete: 'Выпуск новичка',
    shop_purchase: 'Товар лавки',
    frame_purchase: 'Рамка аватара',
    cosmetic_purchase: 'Оформление профиля',
    style_bundle_refund: 'Возврат дублей набора',
    redeem_medal_slot: 'Слот для медалей',
    medal_purchase: 'Чеканка медали',
    uid_purchase: 'Покупка UID',
    game_quarry_bet: 'Каменоломня: ставка',
    game_quarry_win: 'Каменоломня: приз',
    game_codebreaker_bet: 'Дешифратор: вход',
    game_codebreaker_win: 'Дешифратор: приз',
    game_mines_bet: 'Рудник: ставка',
    game_mines_win: 'Рудник: вывод',
    game_wheel_bet: 'Колесо: ставка',
    game_wheel_win: 'Колесо: приз',
    game_blackjack_bet: 'Блэкджек: ставка',
    game_blackjack_win: 'Блэкджек: победа',
    game_blackjack_push: 'Блэкджек: ничья',
    game_hilo_bet: 'Выше-Ниже: ставка',
    game_hilo_win: 'Выше-Ниже: вывод',
    clawback: 'Списание награды',
    admin_adjust: 'Корректировка админа',
  },
  fr: {
    register_bonus: 'Bonus de bienvenue',
    genesis_airdrop: 'Dotation initiale',
    daily_checkin: 'Pointage quotidien',
    makeup_checkin_reward: 'Récompense rattrapage',
    makeup_checkin_cost: 'Coût de rattrapage',
    invite_inviter: 'Prime parrainage',
    invite_invitee: 'Cadeau invité',
    post_comment: 'Commentaire blog',
    circle_thread: 'Sujet de forum',
    circle_reply: 'Réponse de forum',
    reply_received: 'Réponse reçue',
    reaction_received: 'Réaction reçue',
    qa_accepted: 'Meilleure réponse',
    thread_featured: 'Sujet mis en avant',
    guestbook_post: 'Livre d’or',
    tip_sent: 'Pourboire envoyé',
    tip_received: 'Pourboire reçu',
    bounty_lock: 'Prime bloquée',
    bounty_add: 'Prime augmentée',
    bounty_won: 'Prime remportée',
    bounty_refund: 'Prime remboursée',
    resource_unlock_spend: 'Déblocage ressource',
    resource_unlock_earn: 'Revenu ressource',
    level_up: 'Ascension de rang',
    bump_thread: 'Remonter le sujet',
    highlight_thread: 'Mise en avant',
    custom_seal: 'Sceau personnalisé',
    redeem_invite_quota: 'Quota d’invitations',
    redeem_circle_quota: 'Quota de salons',
    change_username: 'Changement identifiant',
    ai_invoke_cost: 'Requête @AI',
    ai_invoke_refund: 'Remboursement @AI',
    weekly_quest: 'Défi hebdomadaire',
    onboarding_quest: 'Parcours débutant',
    onboarding_complete: 'Diplôme débutant',
    shop_purchase: 'Article boutique',
    frame_purchase: 'Cadre d’avatar',
    cosmetic_purchase: 'Style d’identité',
    style_bundle_refund: 'Remboursement doublon',
    redeem_medal_slot: 'Emplacement médaille',
    medal_purchase: 'Forge de médaille',
    uid_purchase: 'Achat UID rare',
    game_quarry_bet: 'Carrière : mise',
    game_quarry_win: 'Carrière : gain',
    game_codebreaker_bet: 'Décodeur : entrée',
    game_codebreaker_win: 'Décodeur : gain',
    game_mines_bet: 'Mines : mise',
    game_mines_win: 'Mines : retrait',
    game_wheel_bet: 'Roue : mise',
    game_wheel_win: 'Roue : gain',
    game_blackjack_bet: 'Blackjack : mise',
    game_blackjack_win: 'Blackjack : victoire',
    game_blackjack_push: 'Blackjack : égalité',
    game_hilo_bet: 'Hi-Lo : mise',
    game_hilo_win: 'Hi-Lo : retrait',
    clawback: 'Rappel de récompense',
    admin_adjust: 'Ajustement admin',
  },
  de: {
    register_bonus: 'Willkommensbonus',
    genesis_airdrop: 'Genesis-Gutschrift',
    daily_checkin: 'Täglicher Check-in',
    makeup_checkin_reward: 'Nachhol-Belohnung',
    makeup_checkin_cost: 'Nachhol-Kosten',
    invite_inviter: 'Einladungsbonus',
    invite_invitee: 'Einladungsgeschenk',
    post_comment: 'Blog-Kommentar',
    circle_thread: 'Forenthema',
    circle_reply: 'Forenantwort',
    reply_received: 'Antwort erhalten',
    reaction_received: 'Reaktion erhalten',
    qa_accepted: 'Beste Antwort',
    thread_featured: 'Hervorgehobenes Thema',
    guestbook_post: 'Gästebucheintrag',
    tip_sent: 'Trinkgeld gesendet',
    tip_received: 'Trinkgeld erhalten',
    bounty_lock: 'Kopfgeld hinterlegt',
    bounty_add: 'Kopfgeld erhöht',
    bounty_won: 'Kopfgeld gewonnen',
    bounty_refund: 'Kopfgeld erstattet',
    resource_unlock_spend: 'Ressource freigeschaltet',
    resource_unlock_earn: 'Freischalt-Erlös',
    level_up: 'Stufenaufstieg',
    bump_thread: 'Thema pushen',
    highlight_thread: 'Highlight-Karte',
    custom_seal: 'Persönliches Siegel',
    redeem_invite_quota: 'Einladungskontingent',
    redeem_circle_quota: 'Bereichs-Kontingent',
    change_username: 'Benutzername ändern',
    ai_invoke_cost: '@AI-Anfrage',
    ai_invoke_refund: '@AI-Erstattung',
    weekly_quest: 'Wochenaufgabe',
    onboarding_quest: 'Starter-Aufgabe',
    onboarding_complete: 'Starter-Abschluss',
    shop_purchase: 'Shop-Artikel',
    frame_purchase: 'Avatar-Rahmen',
    cosmetic_purchase: 'Stil-Dekor',
    style_bundle_refund: 'Set-Duplikat-Erstattung',
    redeem_medal_slot: 'Medaillen-Slot +1',
    medal_purchase: 'Medaillen-Prägung',
    uid_purchase: 'Wunsch-UID',
    game_quarry_bet: 'Steinbruch: Einsatz',
    game_quarry_win: 'Steinbruch: Gewinn',
    game_codebreaker_bet: 'Codeknacker: Einsatz',
    game_codebreaker_win: 'Codeknacker: Gewinn',
    game_mines_bet: 'Minen: Einsatz',
    game_mines_win: 'Minen: Auszahlung',
    game_wheel_bet: 'Glücksrad: Einsatz',
    game_wheel_win: 'Glücksrad: Gewinn',
    game_blackjack_bet: 'Blackjack: Einsatz',
    game_blackjack_win: 'Blackjack: Gewinn',
    game_blackjack_push: 'Blackjack: Remis',
    game_hilo_bet: 'Hi-Lo: Einsatz',
    game_hilo_win: 'Hi-Lo: Auszahlung',
    clawback: 'Rückbuchung',
    admin_adjust: 'Admin-Korrektur',
  },
  es: {
    register_bonus: 'Bono de bienvenida',
    genesis_airdrop: 'Airdrop Génesis',
    daily_checkin: 'Registro diario',
    makeup_checkin_reward: 'Recompensa de recuperación',
    makeup_checkin_cost: 'Costo de recuperación',
    invite_inviter: 'Bono por invitación',
    invite_invitee: 'Regalo de invitado',
    post_comment: 'Comentario en blog',
    circle_thread: 'Tema en el foro',
    circle_reply: 'Respuesta en el foro',
    reply_received: 'Respuesta recibida',
    reaction_received: 'Reacción recibida',
    qa_accepted: 'Mejor respuesta',
    thread_featured: 'Tema destacado',
    guestbook_post: 'Firma en libro de visitas',
    tip_sent: 'Propina enviada',
    tip_received: 'Propina recibida',
    bounty_lock: 'Recompensa retenida',
    bounty_add: 'Recompensa aumentada',
    bounty_won: 'Recompensa ganada',
    bounty_refund: 'Reembolso de recompensa',
    resource_unlock_spend: 'Desbloqueo de recurso',
    resource_unlock_earn: 'Ingreso por desbloqueo',
    level_up: 'Ascenso de nivel',
    bump_thread: 'Impulsar tema',
    highlight_thread: 'Tarjeta destacada',
    custom_seal: 'Sello personalizado',
    redeem_invite_quota: 'Cupo de invitaciones',
    redeem_circle_quota: 'Cupo de foros',
    change_username: 'Cambio de usuario',
    ai_invoke_cost: 'Consulta @AI',
    ai_invoke_refund: 'Reembolso @AI',
    weekly_quest: 'Reto semanal',
    onboarding_quest: 'Misión de inicio',
    onboarding_complete: 'Graduación inicial',
    shop_purchase: 'Artículo de tienda',
    frame_purchase: 'Marco de avatar',
    cosmetic_purchase: 'Estilo personal',
    style_bundle_refund: 'Reembolso de lote',
    redeem_medal_slot: 'Ranura de medalla +1',
    medal_purchase: 'Forja de medalla',
    uid_purchase: 'Compra de UID',
    game_quarry_bet: 'Cantera: apuesta',
    game_quarry_win: 'Cantera: premio',
    game_codebreaker_bet: 'Cifrado: entrada',
    game_codebreaker_win: 'Cifrado: premio',
    game_mines_bet: 'Minas: apuesta',
    game_mines_win: 'Minas: cobro',
    game_wheel_bet: 'Ruleta: apuesta',
    game_wheel_win: 'Ruleta: premio',
    game_blackjack_bet: 'Blackjack: apuesta',
    game_blackjack_win: 'Blackjack: victoria',
    game_blackjack_push: 'Blackjack: empate',
    game_hilo_bet: 'Hi-Lo: apuesta',
    game_hilo_win: 'Hi-Lo: cobro',
    clawback: 'Reversión',
    admin_adjust: 'Ajuste de admin',
  },
  pt: {
    register_bonus: 'Bônus de boas-vindas',
    genesis_airdrop: 'Crédito Gênese',
    daily_checkin: 'Check-in diário',
    makeup_checkin_reward: 'Recompensa de reposição',
    makeup_checkin_cost: 'Custo de reposição',
    invite_inviter: 'Bônus por convite',
    invite_invitee: 'Presente de convidado',
    post_comment: 'Comentário no blog',
    circle_thread: 'Tópico no fórum',
    circle_reply: 'Resposta no fórum',
    reply_received: 'Resposta recebida',
    reaction_received: 'Reação recebida',
    qa_accepted: 'Melhor resposta',
    thread_featured: 'Tópico em destaque',
    guestbook_post: 'Livro de visitas',
    tip_sent: 'Gorjeta enviada',
    tip_received: 'Gorjeta recebida',
    bounty_lock: 'Recompensa bloqueada',
    bounty_add: 'Recompensa ampliada',
    bounty_won: 'Recompensa ganha',
    bounty_refund: 'Estorno de recompensa',
    resource_unlock_spend: 'Desbloqueio de recurso',
    resource_unlock_earn: 'Receita de desbloqueio',
    level_up: 'Ascensão de nível',
    bump_thread: 'Impulsionar tópico',
    highlight_thread: 'Destaque vermelhão',
    custom_seal: 'Selo personalizado',
    redeem_invite_quota: 'Cota de convites',
    redeem_circle_quota: 'Cota de fóruns',
    change_username: 'Alteração de usuário',
    ai_invoke_cost: 'Consulta @AI',
    ai_invoke_refund: 'Reembolso @AI',
    weekly_quest: 'Desafio semanal',
    onboarding_quest: 'Missão inicial',
    onboarding_complete: 'Conclusão inicial',
    shop_purchase: 'Item da loja',
    frame_purchase: 'Moldura de avatar',
    cosmetic_purchase: 'Estilo pessoal',
    style_bundle_refund: 'Reembolso de conjunto',
    redeem_medal_slot: 'Espaço de medalha +1',
    medal_purchase: 'Forja de medalha',
    uid_purchase: 'Compra de UID',
    game_quarry_bet: 'Pedreira: aposta',
    game_quarry_win: 'Pedreira: prêmio',
    game_codebreaker_bet: 'Decifrador: entrada',
    game_codebreaker_win: 'Decifrador: prêmio',
    game_mines_bet: 'Minas: aposta',
    game_mines_win: 'Minas: saque',
    game_wheel_bet: 'Roleta: aposta',
    game_wheel_win: 'Roleta: prêmio',
    game_blackjack_bet: 'Blackjack: aposta',
    game_blackjack_win: 'Blackjack: vitória',
    game_blackjack_push: 'Blackjack: empate',
    game_hilo_bet: 'Hi-Lo: aposta',
    game_hilo_win: 'Hi-Lo: saque',
    clawback: 'Estorno de prêmio',
    admin_adjust: 'Ajuste administrativo',
  },
};

const NOTE_TEMPLATES = {
  'zh-TW': {
    register_bonus: () => '新會員啟用歡迎禮',
    genesis_airdrop: () => '山石上線創世回饋（按歷史活躍貢獻補發）',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `每日簽到（連續第 ${streak} 天 · 朝露雙倍符 ×2）` : `每日簽到（連續第 ${streak} 天）`,
    makeup_checkin_cost: ({ date }) => `消耗補簽石補救 ${date} 簽到`,
    makeup_checkin_reward: ({ date, streak }) => `補簽成功（${date} · 連續第 ${streak} 天）`,
    invite_inviter: ({ username }) => `成功邀請 ${username} 註冊並啟用`,
    invite_invitee: () => '受好友邀請加入社群額外禮',
    level_up: ({ lv, title }) => `耗石鑄印晉階至 LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `發布問答懸賞凍結（《${title}》）` : '發布問答懸賞凍結'),
    bounty_add: ({ title }) => (title ? `追加問答懸賞（《${title}》）` : '追加問答懸賞'),
    bounty_won: ({ title }) => (title ? `回答獲選最佳答案，贏得懸賞（《${title}》）` : '回答獲選最佳答案，贏得懸賞'),
    bump_thread: ({ title }) => (title ? `擦亮頂帖（《${title}》）` : '擦亮頂帖'),
    highlight_thread: ({ hours, title }) =>
      `使用朱砂高亮卡${hours ? ` ${hours}h` : ''}${title ? `（《${title}》）` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `解鎖資源帖隱藏內容（《${title}》）` : '解鎖資源帖隱藏內容'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} ` : ''}解鎖了你的資源帖${title ? `（《${title}》）` : ''}`,
    redeem_invite_quota: () => '兌換 +1 個社群註冊邀請名額',
    redeem_circle_quota: () => '兌換 +1 個建版額度',
    custom_seal: ({ text }) => (text ? `自訂個人印章「${text}」` : '自訂個人印章'),
    change_username: ({ from, to }) => (from && to ? `修改登入用戶名 ${from} → ${to}` : '修改登入用戶名'),
    game_quarry_bet: () => '採石工坊開啟原石盲盒',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `採石工坊開出「${prize}」${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => '開啟山色密碼破譯挑戰',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `密碼破譯成功（${steps} 步）${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `開啟山石探礦（投入 ${bet} ${symbol} · ${mines} 暗礁）`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `山石探礦結算（${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `啟動瑞士精密大轉盤（投入 ${bet} ${symbol}）`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `瑞士精密大轉盤命中「${label}」（${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `瑞士二十一點加倍追加投入 ${bet} ${symbol}` : `開啟瑞士二十一點牌局（投入 ${bet} ${symbol}）`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `瑞士二十一點天生黑傑克${payout ? ` +${payout} ${symbol}` : ''}`
        : `瑞士二十一點牌局獲勝${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `瑞士二十一點平局退本${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `開啟高低牌鏈挑戰（投入 ${bet} ${symbol}）`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `高低牌鏈提石落袋（${streak} 連猜 · ${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `山石靚號閣購得 UID ${uid}` : '購置專屬靚號'),
  },
  en: {
    register_bonus: () => 'Welcome bonus for activating account',
    genesis_airdrop: () => 'Genesis Shanshi grant for historical contributions',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Daily check-in (Day ${streak} streak · 2× Dew Boost)` : `Daily check-in (Day ${streak} streak)`,
    makeup_checkin_cost: ({ date }) => `Makeup check-in cost for ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Makeup check-in rescued (${date} · Day ${streak} streak)`,
    invite_inviter: ({ username }) => `Invited ${username} who activated their account`,
    invite_invitee: () => 'Bonus gift for joining via friend invite',
    level_up: ({ lv, title }) => `Ascended to LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Q&A bounty escrowed ("${title}")` : 'Q&A bounty escrowed'),
    bounty_add: ({ title }) => (title ? `Added Q&A bounty ("${title}")` : 'Added Q&A bounty'),
    bounty_won: ({ title }) => (title ? `Best answer bounty won ("${title}")` : 'Best answer bounty won'),
    bump_thread: ({ title }) => (title ? `Bumped thread ("${title}")` : 'Bumped thread'),
    highlight_thread: ({ hours, title }) =>
      `Vermilion spotlight${hours ? ` ${hours}h` : ''}${title ? ` ("${title}")` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Unlocked hidden resource ("${title}")` : 'Unlocked hidden resource'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} unlocked` : 'Unlocked'} your resource${title ? ` ("${title}")` : ''}`,
    redeem_invite_quota: () => 'Redeemed +1 invite quota slot',
    redeem_circle_quota: () => 'Redeemed +1 board creation slot',
    custom_seal: ({ text }) => (text ? `Custom Swiss seal "${text}"` : 'Custom Swiss seal'),
    change_username: ({ from, to }) => (from && to ? `Changed handle ${from} → ${to}` : 'Changed login username'),
    game_quarry_bet: () => 'Opened a Quarry blind box',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Quarry draw won "${prize}"${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Started Swiss Codebreaker challenge',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Cracked code in ${steps} steps${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Started Shanshi Mines (${bet} ${symbol} · ${mines} hazards)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Shanshi Mines payout (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Spun Swiss Fortune Wheel (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Fortune Wheel landed "${label}" (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Swiss Blackjack double-down (+${bet} ${symbol})` : `Started Swiss Blackjack (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Swiss Blackjack natural 21${payout ? ` +${payout} ${symbol}` : ''}`
        : `Swiss Blackjack win${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Swiss Blackjack push refund${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Started Hi-Lo Cascade (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Hi-Lo Cascade cashout (${streak} streak · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `Purchased vanity UID ${uid}` : 'Purchased vanity UID'),
  },
  ja: {
    register_bonus: () => '新規会員アカウント有効化ウェルカム特典',
    genesis_airdrop: () => '山石ローンチ創世還元（過去貢献ボーナス）',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `毎日のチェックイン（${streak}日連続 · 朝露2倍）` : `毎日のチェックイン（${streak}日連続）`,
    makeup_checkin_cost: ({ date }) => `${date} の補填チェックイン消費`,
    makeup_checkin_reward: ({ date, streak }) => `補填チェックイン成功（${date} · ${streak}日連続）`,
    invite_inviter: ({ username }) => `${username} の招待登録が完了`,
    invite_invitee: () => '招待コード登録ボーナス',
    level_up: ({ lv, title }) => `LV.${lv}${title ? ` ${title}` : ''} へ昇格`,
    bounty_lock: ({ title }) => (title ? `Q&A懸賞を設定（「${title}」）` : 'Q&A懸賞を設定'),
    bounty_add: ({ title }) => (title ? `Q&A懸賞を追加（「${title}」）` : 'Q&A懸賞を追加'),
    bounty_won: ({ title }) => (title ? `ベストアンサーで懸賞獲得（「${title}」）` : 'ベストアンサーで懸賞獲得'),
    bump_thread: ({ title }) => (title ? `スレッドを押し上げ（「${title}」）` : 'スレッドを押し上げ'),
    highlight_thread: ({ hours, title }) =>
      `朱砂ハイライト${hours ? ` ${hours}時間` : ''}${title ? `（「${title}」）` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `限定リソースを解放（「${title}」）` : '限定リソースを解放'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} が` : ''}リソースを解放${title ? `（「${title}」）` : ''}`,
    redeem_invite_quota: () => '招待枠 +1 を交換',
    redeem_circle_quota: () => 'ボード作成枠 +1 を交換',
    custom_seal: ({ text }) => (text ? `個人印章「${text}」` : '個人印章'),
    change_username: ({ from, to }) => (from && to ? `ユーザー名変更 ${from} → ${to}` : 'ユーザー名変更'),
    game_quarry_bet: () => '採石ボックスを開封',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `採石ボックス獲得「${prize}」${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => '暗号解読チャレンジ開始',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `${steps}手で暗号解読成功${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `山石採鉱を開始（${bet} ${symbol} · 暗礁${mines}）`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `山石採鉱精算（${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `スイス精密ルーレット回転（${bet} ${symbol}）`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `ルーレット的中「${label}」（${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `ブラックジャック・ダブルダウン（${bet} ${symbol}）` : `ブラックジャック開始（${bet} ${symbol}）`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `ナチュラル・ブラックジャック${payout ? ` +${payout} ${symbol}` : ''}`
        : `ブラックジャック勝利${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `ブラックジャック引き分け返還${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `ハイロー開始（${bet} ${symbol}）`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `ハイロー精算（${streak}連続 · ${mult}×）${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `UID 良番 ${uid} を購入` : 'UID 良番を購入'),
  },
  ko: {
    register_bonus: () => '신규 회원 가입 환영 보너스',
    genesis_airdrop: () => '산석 출시 제네시스 기여 보상',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `일일 출석 (연속 ${streak}일 · 2배 부스트)` : `일일 출석 (연속 ${streak}일)`,
    makeup_checkin_cost: ({ date }) => `${date} 보충 출석 차감`,
    makeup_checkin_reward: ({ date, streak }) => `보충 출석 완료 (${date} · 연속 ${streak}일)`,
    invite_inviter: ({ username }) => `${username} 초대 가입 활성화 보상`,
    invite_invitee: () => '친구 초대 가입 추가 보너스',
    level_up: ({ lv, title }) => `LV.${lv}${title ? ` ${title}` : ''} 승급 완료`,
    bounty_lock: ({ title }) => (title ? `Q&A 현상금 예치 ("${title}")` : 'Q&A 현상금 예치'),
    bounty_add: ({ title }) => (title ? `Q&A 현상금 추가 ("${title}")` : 'Q&A 현상금 추가'),
    bounty_won: ({ title }) => (title ? `베스트 답변 현상금 획득 ("${title}")` : '베스트 답변 현상금 획득'),
    bump_thread: ({ title }) => (title ? `게시글 끌어올리기 ("${title}")` : '게시글 끌어올리기'),
    highlight_thread: ({ hours, title }) =>
      `하이라이트 카드${hours ? ` ${hours}시간` : ''}${title ? ` ("${title}")` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `숨김 리소스 잠금 해제 ("${title}")` : '숨김 리소스 잠금 해제'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username}님이 ` : ''}리소스 잠금 해제${title ? ` ("${title}")` : ''}`,
    redeem_invite_quota: () => '초대 한도 +1 교환',
    redeem_circle_quota: () => '게시판 생성 한도 +1 교환',
    custom_seal: ({ text }) => (text ? `맞춤 인장 "${text}"` : '맞춤 인장'),
    change_username: ({ from, to }) => (from && to ? `사용자명 변경 ${from} → ${to}` : '사용자명 변경'),
    game_quarry_bet: () => '채석 공방 원석 박스 개봉',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `채석 박스 획득 "${prize}"${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => '암호 해독 챌린지 시작',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `${steps}회 만에 암호 해독 성공${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `산석 광산 탐사 시작 (${bet} ${symbol} · 함정 ${mines})`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `산석 광산 정산 (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `스위스 행운 룰렛 회전 (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `행운 룰렛 적중 "${label}" (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `스위스 블랙잭 더블 다운 (${bet} ${symbol})` : `스위스 블랙잭 시작 (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `내추럴 블랙잭 달성${payout ? ` +${payout} ${symbol}` : ''}`
        : `스위스 블랙잭 승리${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `스위스 블랙잭 무승부 환급${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `하이로우 카드 체인 시작 (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `하이로우 정산 (${streak}연속 · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `UID 번호 ${uid} 구매` : 'UID 번호 구매'),
  },
  ru: {
    register_bonus: () => 'Приветственный бонус за активацию',
    genesis_airdrop: () => 'Стартовое начисление за вклад в сообщество',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Ежедневная отметка (серия ${streak} дн. · ×2)` : `Ежедневная отметка (серия ${streak} дн.)`,
    makeup_checkin_cost: ({ date }) => `Списание за восстановление отметки ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Отметка восстановлена (${date} · серия ${streak} дн.)`,
    invite_inviter: ({ username }) => `Приглашённый ${username} активировал аккаунт`,
    invite_invitee: () => 'Подарок за регистрацию по приглашению',
    level_up: ({ lv, title }) => `Повышение до LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Залог награды Q&A («${title}»)` : 'Залог награды Q&A'),
    bounty_add: ({ title }) => (title ? `Добавлена награда Q&A («${title}»)` : 'Добавлена награда Q&A'),
    bounty_won: ({ title }) => (title ? `Награда за лучший ответ («${title}»)` : 'Награда за лучший ответ'),
    bump_thread: ({ title }) => (title ? `Поднятие темы («${title}»)` : 'Поднятие темы'),
    highlight_thread: ({ hours, title }) =>
      `Выделение темы${hours ? ` ${hours} ч` : ''}${title ? ` («${title}»)` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Открытие ресурса («${title}»)` : 'Открытие ресурса'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} открыл ` : 'Открытие '}ваш ресурс${title ? ` («${title}»)` : ''}`,
    redeem_invite_quota: () => 'Обмен +1 квоты приглашений',
    redeem_circle_quota: () => 'Обмен +1 квоты разделов',
    custom_seal: ({ text }) => (text ? `Личная печать «${text}»` : 'Личная печать'),
    change_username: ({ from, to }) => (from && to ? `Смена логина ${from} → ${to}` : 'Смена логина'),
    game_quarry_bet: () => 'Открытие блока в Каменоломне',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Приз Каменоломни «${prize}»${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Запуск игры «Дешифратор»',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Код взломан за ${steps} ходов${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Запуск «Рудника» (${bet} ${symbol} · ${mines} мин)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Выплата в «Руднике» (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Вращение Колеса Фортуны (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Колесо Фортуны: «${label}» (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Удвоение в Блэкджеке (${bet} ${symbol})` : `Старт Блэкджека (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Натуральный Блэкджек${payout ? ` +${payout} ${symbol}` : ''}`
        : `Победа в Блэкджеке${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Ничья в Блэкджеке, возврат${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Старт «Выше-Ниже» (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Вывод «Выше-Ниже» (${streak} подряд · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `Покупка UID ${uid}` : 'Покупка красивого UID'),
  },
  fr: {
    register_bonus: () => 'Bonus de bienvenue après activation',
    genesis_airdrop: () => 'Dotation Genesis pour contributions historiques',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Pointage quotidien (série ${streak} j · ×2)` : `Pointage quotidien (série ${streak} j)`,
    makeup_checkin_cost: ({ date }) => `Coût du rattrapage pour le ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Rattrapage réussi (${date} · série ${streak} j)`,
    invite_inviter: ({ username }) => `${username} a activé son compte via votre invitation`,
    invite_invitee: () => 'Bonus d’inscription par parrainage',
    level_up: ({ lv, title }) => `Ascension au rang LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Prime Q&R bloquée (« ${title} »)` : 'Prime Q&R bloquée'),
    bounty_add: ({ title }) => (title ? `Prime Q&R augmentée (« ${title} »)` : 'Prime Q&R augmentée'),
    bounty_won: ({ title }) => (title ? `Prime meilleure réponse (« ${title} »)` : 'Prime meilleure réponse'),
    bump_thread: ({ title }) => (title ? `Sujet remonté (« ${title} »)` : 'Sujet remonté'),
    highlight_thread: ({ hours, title }) =>
      `Mise en avant${hours ? ` ${hours}h` : ''}${title ? ` (« ${title} »)` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Ressource débloquée (« ${title} »)` : 'Ressource débloquée'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} a débloqué ` : 'Déblocage de '}votre ressource${title ? ` (« ${title} »)` : ''}`,
    redeem_invite_quota: () => 'Échange de +1 quota d’invitation',
    redeem_circle_quota: () => 'Échange de +1 quota de salon',
    custom_seal: ({ text }) => (text ? `Sceau personnalisé « ${text} »` : 'Sceau personnalisé'),
    change_username: ({ from, to }) => (from && to ? `Identifiant changé ${from} → ${to}` : 'Changement d’identifiant'),
    game_quarry_bet: () => 'Ouverture d’un bloc à la Carrière',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Gain Carrière « ${prize} »${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Défi Décodeur lancé',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Code déchiffré en ${steps} essais${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Partie Mines (${bet} ${symbol} · ${mines} mines)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Retrait Mines (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Lancer Roue Suisse (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Roue Suisse « ${label} » (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Doublement Blackjack (${bet} ${symbol})` : `Partie Blackjack (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Blackjack naturel${payout ? ` +${payout} ${symbol}` : ''}`
        : `Victoire Blackjack${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Égalité Blackjack remboursée${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Partie Hi-Lo (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Retrait Hi-Lo (série ${streak} · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `Achat de l’UID ${uid}` : 'Achat d’un UID rare'),
  },
  de: {
    register_bonus: () => 'Willkommensbonus nach Kontoaktivierung',
    genesis_airdrop: () => 'Genesis-Gutschrift für bisherige Beiträge',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Täglicher Check-in (Serie ${streak} Tage · 2×)` : `Täglicher Check-in (Serie ${streak} Tage)`,
    makeup_checkin_cost: ({ date }) => `Nachhol-Check-in Kosten für ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Nachhol-Check-in erfolgreich (${date} · Serie ${streak} Tage)`,
    invite_inviter: ({ username }) => `${username} wurde erfolgreich eingeladen`,
    invite_invitee: () => 'Willkommensgeschenk über Einladung',
    level_up: ({ lv, title }) => `Aufstieg auf LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Q&A-Kopfgeld hinterlegt („${title}“)` : 'Q&A-Kopfgeld hinterlegt'),
    bounty_add: ({ title }) => (title ? `Q&A-Kopfgeld erhöht („${title}“)` : 'Q&A-Kopfgeld erhöht'),
    bounty_won: ({ title }) => (title ? `Kopfgeld für beste Antwort („${title}“)` : 'Kopfgeld für beste Antwort'),
    bump_thread: ({ title }) => (title ? `Thema gepusht („${title}“)` : 'Thema gepusht'),
    highlight_thread: ({ hours, title }) =>
      `Highlight-Karte${hours ? ` ${hours}h` : ''}${title ? ` („${title}“)` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Ressource freigeschaltet („${title}“)` : 'Ressource freigeschaltet'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} hat ` : ''}deine Ressource freigeschaltet${title ? ` („${title}“)` : ''}`,
    redeem_invite_quota: () => '+1 Einladungskontingent eingelöst',
    redeem_circle_quota: () => '+1 Bereichs-Kontingent eingelöst',
    custom_seal: ({ text }) => (text ? `Persönliches Siegel „${text}“` : 'Persönliches Siegel'),
    change_username: ({ from, to }) => (from && to ? `Benutzername geändert ${from} → ${to}` : 'Benutzername geändert'),
    game_quarry_bet: () => 'Steinbruch-Box geöffnet',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Steinbruch-Gewinn „${prize}“${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Codeknacker-Runde gestartet',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Code in ${steps} Zügen geknackt${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Minen-Runde gestartet (${bet} ${symbol} · ${mines} Minen)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Minen-Auszahlung (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Schweizer Glücksrad gedreht (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Glücksrad „${label}“ (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Blackjack verdoppelt (${bet} ${symbol})` : `Blackjack-Runde gestartet (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Natürlicher Blackjack${payout ? ` +${payout} ${symbol}` : ''}`
        : `Blackjack gewonnen${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Blackjack Unentschieden erstattet${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Hi-Lo-Runde gestartet (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Hi-Lo-Auszahlung (${streak}er-Serie · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `Wunsch-UID ${uid} erworben` : 'Wunsch-UID erworben'),
  },
  es: {
    register_bonus: () => 'Bono de bienvenida por activación',
    genesis_airdrop: () => 'Airdrop Génesis por contribuciones previas',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Registro diario (racha día ${streak} · ×2)` : `Registro diario (racha día ${streak})`,
    makeup_checkin_cost: ({ date }) => `Costo de recuperación para ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Recuperación completada (${date} · racha día ${streak})`,
    invite_inviter: ({ username }) => `${username} se registró con tu invitación`,
    invite_invitee: () => 'Regalo extra por registro con invitación',
    level_up: ({ lv, title }) => `Ascenso a LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Recompensa Q&A retenida («${title}»)` : 'Recompensa Q&A retenida'),
    bounty_add: ({ title }) => (title ? `Recompensa Q&A ampliada («${title}»)` : 'Recompensa Q&A ampliada'),
    bounty_won: ({ title }) => (title ? `Recompensa por mejor respuesta («${title}»)` : 'Recompensa por mejor respuesta'),
    bump_thread: ({ title }) => (title ? `Tema impulsado («${title}»)` : 'Tema impulsado'),
    highlight_thread: ({ hours, title }) =>
      `Tarjeta destacada${hours ? ` ${hours}h` : ''}${title ? ` («${title}»)` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Recurso desbloqueado («${title}»)` : 'Recurso desbloqueado'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} desbloqueó ` : 'Desbloqueo de '}tu recurso${title ? ` («${title}»)` : ''}`,
    redeem_invite_quota: () => 'Canjeado +1 cupo de invitación',
    redeem_circle_quota: () => 'Canjeado +1 cupo de foro',
    custom_seal: ({ text }) => (text ? `Sello personalizado «${text}»` : 'Sello personalizado'),
    change_username: ({ from, to }) => (from && to ? `Usuario cambiado ${from} → ${to}` : 'Usuario cambiado'),
    game_quarry_bet: () => 'Caja de la Cantera abierta',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Premio de Cantera «${prize}»${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Desafío de Cifrado iniciado',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Código descifrado en ${steps} pasos${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Partida de Minas (${bet} ${symbol} · ${mines} minas)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Cobro en Minas (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Giro en Ruleta Suiza (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Ruleta Suiza «${label}» (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Doble en Blackjack (${bet} ${symbol})` : `Partida de Blackjack (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Blackjack natural${payout ? ` +${payout} ${symbol}` : ''}`
        : `Victoria en Blackjack${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Empate en Blackjack reembolsado${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Partida de Hi-Lo (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Cobro en Hi-Lo (racha ${streak} · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `UID especial ${uid} adquirido` : 'UID especial adquirido'),
  },
  pt: {
    register_bonus: () => 'Bônus de boas-vindas pela ativação',
    genesis_airdrop: () => 'Crédito Gênese por contribuições anteriores',
    daily_checkin: ({ streak, boosted }) =>
      boosted ? `Check-in diário (sequência dia ${streak} · 2×)` : `Check-in diário (sequência dia ${streak})`,
    makeup_checkin_cost: ({ date }) => `Custo de reposição para ${date}`,
    makeup_checkin_reward: ({ date, streak }) => `Reposição concluída (${date} · sequência dia ${streak})`,
    invite_inviter: ({ username }) => `${username} ativou a conta pelo seu convite`,
    invite_invitee: () => 'Bônus extra por cadastro via convite',
    level_up: ({ lv, title }) => `Ascensão para LV.${lv}${title ? ` ${title}` : ''}`,
    bounty_lock: ({ title }) => (title ? `Recompensa Q&A retida (“${title}”)` : 'Recompensa Q&A retida'),
    bounty_add: ({ title }) => (title ? `Recompensa Q&A ampliada (“${title}”)` : 'Recompensa Q&A ampliada'),
    bounty_won: ({ title }) => (title ? `Recompensa por melhor resposta (“${title}”)` : 'Recompensa por melhor resposta'),
    bump_thread: ({ title }) => (title ? `Tópico impulsionado (“${title}”)` : 'Tópico impulsionado'),
    highlight_thread: ({ hours, title }) =>
      `Destaque vermelhão${hours ? ` ${hours}h` : ''}${title ? ` (“${title}”)` : ''}`,
    resource_unlock_spend: ({ title }) => (title ? `Recurso desbloqueado (“${title}”)` : 'Recurso desbloqueado'),
    resource_unlock_earn: ({ username, title }) =>
      `${username ? `${username} desbloqueou ` : 'Desbloqueio do '}seu recurso${title ? ` (“${title}”)` : ''}`,
    redeem_invite_quota: () => 'Resgatado +1 cota de convite',
    redeem_circle_quota: () => 'Resgatado +1 cota de fórum',
    custom_seal: ({ text }) => (text ? `Selo personalizado “${text}”` : 'Selo personalizado'),
    change_username: ({ from, to }) => (from && to ? `Usuário alterado ${from} → ${to}` : 'Usuário alterado'),
    game_quarry_bet: () => 'Caixa da Pedreira aberta',
    game_quarry_win: ({ prize, payout, symbol }) =>
      `Prêmio da Pedreira “${prize}”${payout ? ` +${payout} ${symbol}` : ''}`,
    game_codebreaker_bet: () => 'Desafio Decifrador iniciado',
    game_codebreaker_win: ({ steps, payout, symbol }) =>
      `Código decifrado em ${steps} tentativas${payout ? ` +${payout} ${symbol}` : ''}`,
    game_mines_bet: ({ bet, mines, symbol }) =>
      `Partida de Minas (${bet} ${symbol} · ${mines} minas)`,
    game_mines_win: ({ mult, payout, symbol }) =>
      `Saque em Minas (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_wheel_bet: ({ bet, symbol }) => `Giro na Roleta Suíça (${bet} ${symbol})`,
    game_wheel_win: ({ label, mult, payout, symbol }) =>
      `Roleta Suíça “${label}” (${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_bet: ({ bet, doubled, symbol }) =>
      doubled ? `Dobra no Blackjack (${bet} ${symbol})` : `Partida de Blackjack (${bet} ${symbol})`,
    game_blackjack_win: ({ blackjack, payout, symbol }) =>
      blackjack
        ? `Blackjack natural${payout ? ` +${payout} ${symbol}` : ''}`
        : `Vitória no Blackjack${payout ? ` +${payout} ${symbol}` : ''}`,
    game_blackjack_push: ({ payout, symbol }) =>
      `Empate no Blackjack reembolsado${payout ? ` +${payout} ${symbol}` : ''}`,
    game_hilo_bet: ({ bet, symbol }) => `Partida de Hi-Lo (${bet} ${symbol})`,
    game_hilo_win: ({ streak, mult, payout, symbol }) =>
      `Saque no Hi-Lo (sequência ${streak} · ${mult}×)${payout ? ` +${payout} ${symbol}` : ''}`,
    uid_purchase: ({ uid }) => (uid ? `UID especial ${uid} adquirido` : 'UID especial adquirido'),
  },
};

const DEFAULT_LEVEL_TITLES_I18N = {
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
};

function resolveLocalizedLevelTitle(lv, rawTitleZh, rawTitleEn, lang) {
  const def = DEFAULT_LEVEL_TITLES_I18N[lv];
  const zhVal = String(rawTitleZh || '').trim();
  const enVal = String(rawTitleEn || '').trim();
  if (def && (!zhVal || zhVal === def.zh) && (!enVal || enVal === def.en)) {
    return def[lang] || def.en;
  }
  if (lang === 'zh' || lang === 'zh-TW' || lang === 'ja') {
    return zhVal || enVal || '';
  }
  return enVal || zhVal || '';
}

const PRIZE_LABELS_I18N = {
  pebble_return: {
    'zh-TW': '碎石回饋',
    en: 'Pebble Return',
    ja: '砕石リターン',
    ko: '조약돌 환급',
    ru: 'Крошка камня',
    fr: 'Éclat de pierre',
    de: 'Kiesel-Rücklauf',
    es: 'Retorno de guijarro',
    pt: 'Retorno de seixo',
  },
  quartz_return: {
    'zh-TW': '潤石原礦',
    en: 'Quartz Return',
    ja: '石英原鉱',
    ko: '석영 원석',
    ru: 'Кварцевая руда',
    fr: 'Minerai de quartz',
    de: 'Quarz-Erz',
    es: 'Mineral de cuarzo',
    pt: 'Minério de quartzo',
  },
  bump_pass_drop: {
    'zh-TW': '擦亮頂帖券 ×1',
    en: 'Bump Pass ×1',
    ja: '押し上げ券 ×1',
    ko: '끌어올리기권 ×1',
    ru: 'Купон поднятия ×1',
    fr: 'Passe remontée ×1',
    de: 'Push-Pass ×1',
    es: 'Pase impulso ×1',
    pt: 'Passe impulso ×1',
  },
  makeup_drop: {
    'zh-TW': '斷簽補簽卡 ×1',
    en: 'Makeup Card ×1',
    ja: '補填カード ×1',
    ko: '보충 출석 카드 ×1',
    ru: 'Карта восстановления ×1',
    fr: 'Carte rattrapage ×1',
    de: 'Nachhol-Karte ×1',
    es: 'Tarjeta recuperación ×1',
    pt: 'Cartão reposição ×1',
  },
  gold_vein: {
    'zh-TW': '精石暴擊',
    en: 'Gold Vein',
    ja: '精石クリティカル',
    ko: '황금 광맥',
    ru: 'Золотая жила',
    fr: 'Filon d’or',
    de: 'Goldader',
    es: 'Veta dorada',
    pt: 'Veio dourado',
  },
  highlight_drop: {
    'zh-TW': '朱砂高亮卡 · 24h',
    en: 'Vermilion Spotlight 24h',
    ja: '朱砂ハイライト 24h',
    ko: '주사 하이라이트 24h',
    ru: 'Выделение 24ч',
    fr: 'Mise en avant 24h',
    de: 'Highlight 24h',
    es: 'Destaque 24h',
    pt: 'Destaque 24h',
  },
  vermilion_jackpot: {
    'zh-TW': '極品朱砂原石',
    en: 'Vermilion Jackpot',
    ja: '極上朱砂原石',
    ko: '특급 주사 원석',
    ru: 'Джекпот киновари',
    fr: 'Jackpot vermillon',
    de: 'Zinnober-Jackpot',
    es: 'Premio bermellón',
    pt: 'Jackpot vermelhão',
  },
  medal_drop: {
    'zh-TW': '稀有勳章 · 破譯神算',
    en: 'Rare Medal · Codebreaker',
    ja: '希少勲章・暗号解読王',
    ko: '희귀 훈장 · 암호 해독왕',
    ru: 'Редкая медаль · Дешифратор',
    fr: 'Médaille rare · Décodeur',
    de: 'Seltene Medaille · Codeknacker',
    es: 'Medalla rara · Descifrador',
    pt: 'Medalha rara · Decifrador',
  },
};

const PRIZE_ZH_TO_KEY = {
  碎石回馈: 'pebble_return',
  润石原矿: 'quartz_return',
  '擦亮顶帖券 ×1': 'bump_pass_drop',
  '断签补签卡 ×1': 'makeup_drop',
  精石暴击: 'gold_vein',
  '朱砂高亮卡 · 24h': 'highlight_drop',
  极品朱砂原石: 'vermilion_jackpot',
  '稀有勋章 · 破译神算': 'medal_drop',
};

const WHEEL_SEG_LABELS_I18N = {
  w_jackpot: { 'zh-TW': '傳說暴擊 10×', en: 'Legend 10×', ja: '伝説 10×', ko: '전설 10×', ru: 'Легенда 10×', fr: 'Légende 10×', de: 'Legende 10×', es: 'Leyenda 10×', pt: 'Lenda 10×' },
  w_zero_1: { 'zh-TW': '歸零刻度', en: 'Zero Tick', ja: 'ゼロ目盛', ko: '제로 눈금', ru: 'Ноль', fr: 'Zéro', de: 'Nullpunkt', es: 'Cero', pt: 'Zero' },
  w_x2: { 'zh-TW': '雙倍山石', en: 'Double 2×', ja: 'ダブル 2×', ko: '더블 2×', ru: 'Дубль 2×', fr: 'Double 2×', de: 'Doppelt 2×', es: 'Doble 2×', pt: 'Dobro 2×' },
  w_half_1: { 'zh-TW': '半石回流', en: 'Half 0.5×', ja: '半額戻し 0.5×', ko: '절반 환급 0.5×', ru: 'Половина 0.5×', fr: 'Moitié 0.5×', de: 'Halb 0.5×', es: 'Mitad 0.5×', pt: 'Metade 0.5×' },
  w_x5: { 'zh-TW': '五倍朱砂', en: 'Vermilion 5×', ja: '朱砂 5×', ko: '주사 5×', ru: 'Киноварь 5×', fr: 'Vermillon 5×', de: 'Zinnober 5×', es: 'Bermellón 5×', pt: 'Vermelhão 5×' },
  w_even_1: { 'zh-TW': '原石返本', en: 'Even 1×', ja: '等倍返還 1×', ko: '원금 회수 1×', ru: 'Возврат 1×', fr: 'Pair 1×', de: 'Einsatz 1×', es: 'Par 1×', pt: 'Par 1×' },
  w_x8: { 'zh-TW': '八倍疊峰', en: 'Summit 8×', ja: '畳峰 8×', ko: '첩봉 8×', ru: 'Вершина 8×', fr: 'Sommet 8×', de: 'Gipfel 8×', es: 'Cumbre 8×', pt: 'Cume 8×' },
  w_zero_2: { 'zh-TW': '空轉指針', en: 'Dry Spin', ja: '空回り', ko: '공회전', ru: 'Пустой ход', fr: 'Tour sec', de: 'Leerlauf', es: 'Giro vacío', pt: 'Giro vazio' },
  w_x15: { 'zh-TW': '順風增益', en: 'Tailwind 1.5×', ja: '追い風 1.5×', ko: '순풍 1.5×', ru: 'Прирост 1.5×', fr: 'Élan 1.5×', de: 'Rückenwind 1.5×', es: 'Impulso 1.5×', pt: 'Impulso 1.5×' },
  w_half_2: { 'zh-TW': '碎石微光', en: 'Spark 0.5×', ja: '微光 0.5×', ko: '미광 0.5×', ru: 'Искра 0.5×', fr: 'Éclat 0.5×', de: 'Funke 0.5×', es: 'Chispa 0.5×', pt: 'Brilho 0.5×' },
  w_x3: { 'zh-TW': '三倍暴擊', en: 'Triple 3×', ja: 'トリプル 3×', ko: '트리플 3×', ru: 'Тройной 3×', fr: 'Triple 3×', de: 'Dreifach 3×', es: 'Triple 3×', pt: 'Triplo 3×' },
  w_even_2: { 'zh-TW': '穩石回本', en: 'Steady 1×', ja: '安定 1×', ko: '안정 1×', ru: 'Стабильно 1×', fr: 'Stable 1×', de: 'Stabil 1×', es: 'Firme 1×', pt: 'Firme 1×' },
};

export function getLedgerKindLabel(kind, lang = 'en') {
  const dict = KIND_LABELS[lang] || KIND_LABELS.en;
  return dict[kind] || KIND_LABELS.en[kind] || String(kind || '');
}

export function getLedgerCategoryLabel(category, lang = 'en') {
  const dict = CATEGORY_LABELS[lang] || CATEGORY_LABELS.en;
  return dict[category] || CATEGORY_LABELS.en[category] || String(category || '');
}

function extractBracketTitle(note) {
  const m = /《([^》]+)》/.exec(String(note || ''));
  return m ? m[1] : '';
}

function extractCornerQuote(note) {
  const m = /「([^」]+)」/.exec(String(note || ''));
  return m ? m[1] : '';
}

const BUFF_SUFFIX_I18N = {
  'zh-TW': {
    freeze: '連簽凍結盾守護',
    critHit: (m) => `簽到暴擊 ×${m}`,
    critMiss: '暴擊未觸發',
    critMissDew: '暴擊未觸發 · 朝露雙倍保底 ×2',
    dew: '朝露雙倍符 ×2',
    inkBoost: '墨韻雙倍 ×2',
    weeklyBoost: '週常增幅 ×1.5',
    levelVoucher: (s, sym) => `85折券省 ${s} ${sym}`,
    shopCoupon: (s, sym) => `八折禮券省 ${s} ${sym}`,
  },
  en: {
    freeze: 'Streak Freeze Shield',
    critHit: (m) => `Check-in Crit ×${m}`,
    critMiss: 'Crit Missed (1×)',
    critMissDew: 'Crit Missed · 2× Dew Fallback',
    dew: '2× Dew Boost',
    inkBoost: '2× Ink Boost',
    weeklyBoost: '1.5× Weekly Boost',
    levelVoucher: (s, sym) => `15% Voucher saved ${s} ${sym}`,
    shopCoupon: (s, sym) => `20% Coupon saved ${s} ${sym}`,
  },
  ja: {
    freeze: '連記録シールド守護',
    critHit: (m) => `チェックイン会心 ×${m}`,
    critMiss: '会心不発 (1×)',
    critMissDew: '会心不発・朝露2倍適用',
    dew: '朝露2倍',
    inkBoost: '創作2倍バフ',
    weeklyBoost: '週間報酬1.5倍',
    levelVoucher: (s, sym) => `15%割引券 -${s} ${sym}`,
    shopCoupon: (s, sym) => `20%割引券 -${s} ${sym}`,
  },
  ko: {
    freeze: '연속 출석 보호막',
    critHit: (m) => `출석 치명타 ×${m}`,
    critMiss: '치명타 미발동 (1×)',
    critMissDew: '치명타 미발동 · 2배 부스트 적용',
    dew: '2배 부스트',
    inkBoost: '활동 2배 부스트',
    weeklyBoost: '주간 보상 1.5배',
    levelVoucher: (s, sym) => `승급 15% 할인 -${s} ${sym}`,
    shopCoupon: (s, sym) => `마켓 20% 쿠폰 -${s} ${sym}`,
  },
  ru: {
    freeze: 'Щит серии',
    critHit: (m) => `Крит отметки ×${m}`,
    critMiss: 'Без крита (1×)',
    critMissDew: 'Без крита · буст ×2',
    dew: 'Буст ×2',
    inkBoost: 'Активность ×2',
    weeklyBoost: 'Квест недели ×1.5',
    levelVoucher: (s, sym) => `Скидка 15% (-${s} ${sym})`,
    shopCoupon: (s, sym) => `Купон 20% (-${s} ${sym})`,
  },
  fr: {
    freeze: 'Bouclier de série',
    critHit: (m) => `Critique ×${m}`,
    critMiss: 'Sans critique (1×)',
    critMissDew: 'Sans critique · Boost ×2',
    dew: 'Boost ×2',
    inkBoost: 'Bonus création ×2',
    weeklyBoost: 'Défi hebdo ×1.5',
    levelVoucher: (s, sym) => `Bon -15% (-${s} ${sym})`,
    shopCoupon: (s, sym) => `Coupon -20% (-${s} ${sym})`,
  },
  de: {
    freeze: 'Serien-Schutzschild',
    critHit: (m) => `Check-in-Krit ×${m}`,
    critMiss: 'Kein Krit (1×)',
    critMissDew: 'Kein Krit · 2×-Boost',
    dew: '2×-Boost',
    inkBoost: '2× Aktivitäts-Boost',
    weeklyBoost: 'Wochen-Boost ×1.5',
    levelVoucher: (s, sym) => `15%-Gutschein (-${s} ${sym})`,
    shopCoupon: (s, sym) => `20%-Gutschein (-${s} ${sym})`,
  },
  es: {
    freeze: 'Escudo de racha',
    critHit: (m) => `Crítico ×${m}`,
    critMiss: 'Sin crítico (1×)',
    critMissDew: 'Sin crítico · Bono ×2',
    dew: 'Bono ×2',
    inkBoost: 'Actividad ×2',
    weeklyBoost: 'Reto semanal ×1.5',
    levelVoucher: (s, sym) => `Cupón 15% (-${s} ${sym})`,
    shopCoupon: (s, sym) => `Cupón 20% (-${s} ${sym})`,
  },
  pt: {
    freeze: 'Escudo de sequência',
    critHit: (m) => `Crítico ×${m}`,
    critMiss: 'Sem crítico (1×)',
    critMissDew: 'Sem crítico · Bônus 2×',
    dew: 'Bônus 2×',
    inkBoost: 'Atividade 2×',
    weeklyBoost: 'Desafio semanal ×1.5',
    levelVoucher: (s, sym) => `Cupom 15% (-${s} ${sym})`,
    shopCoupon: (s, sym) => `Cupom 20% (-${s} ${sym})`,
  },
};

export function formatLedgerDisplayNote(item, { lang = 'en', symbol = 'SS' } = {}) {
  const rawNote = String(item?.note || '').trim();
  const kindLabel = getLedgerKindLabel(item?.kind, lang);
  if (lang === 'zh') {
    return rawNote || kindLabel;
  }

  const tpl = NOTE_TEMPLATES[lang] || NOTE_TEMPLATES.en;
  const meta = item?.meta && typeof item.meta === 'object' ? item.meta : {};
  const kind = String(item?.kind || '');

  switch (kind) {
    case 'register_bonus':
    case 'genesis_airdrop':
    case 'invite_invitee':
    case 'redeem_invite_quota':
    case 'redeem_circle_quota':
    case 'game_quarry_bet':
    case 'game_codebreaker_bet':
      return tpl[kind] ? tpl[kind]({}) : kindLabel;

    case 'daily_checkin': {
      const streakMatch = /第\s*(\d+)\s*天/.exec(rawNote);
      const streak = Number(meta.streak || meta.streakDay || streakMatch?.[1] || 1);
      const boosted = Boolean(meta.boosted || /双倍/.test(rawNote));
      const critAttempted = Boolean(meta.critAttempted);
      const critMultiplier = Number(meta.critMultiplier || 1);
      const critMissed = Boolean(meta.critMissed);
      const streakFrozen = Boolean(meta.streakFrozen);
      if (critAttempted || streakFrozen) {
        const base = tpl.daily_checkin({ streak, boosted: false });
        const tags = BUFF_SUFFIX_I18N[lang] || BUFF_SUFFIX_I18N.en;
        const extras = [];
        if (streakFrozen) extras.push(tags.freeze);
        if (critAttempted && critMultiplier >= 2) {
          extras.push(tags.critHit(critMultiplier));
        } else if (critAttempted && critMissed) {
          extras.push(boosted ? tags.critMissDew : tags.critMiss);
        } else if (boosted) {
          extras.push(tags.dew);
        }
        return extras.length > 0 ? `${base} · ${extras.join(' · ')}` : base;
      }
      return tpl.daily_checkin({ streak, boosted });
    }
    case 'makeup_checkin_cost': {
      const dateMatch = /(\d{4}-\d{2}-\d{2})/.exec(rawNote);
      const date = String(meta.targetDate || dateMatch?.[1] || item.bizDate || '');
      return tpl.makeup_checkin_cost({ date });
    }
    case 'makeup_checkin_reward': {
      const dateMatch = /(\d{4}-\d{2}-\d{2})/.exec(rawNote);
      const streakMatch = /第\s*(\d+)\s*天/.exec(rawNote);
      const date = String(meta.targetDate || dateMatch?.[1] || item.bizDate || '');
      const streak = Number(meta.streak || meta.streakDay || streakMatch?.[1] || 1);
      return tpl.makeup_checkin_reward({ date, streak });
    }
    case 'invite_inviter': {
      const uMatch = /@([a-zA-Z0-9_-]+)/.exec(rawNote);
      const username = item.counterparty?.username || meta.inviteeUsername || uMatch?.[1] || '';
      return tpl.invite_inviter({ username: username || 'member' });
    }
    case 'level_up': {
      const lvMatch = /LV\.(\d+)\s*(.*)$/.exec(rawNote);
      const lv = Number(meta.toLevel || lvMatch?.[1] || 2);
      const rawTitleZh = String(meta.titleZh || lvMatch?.[2] || '').trim();
      const rawTitleEn = String(meta.titleEn || '').trim();
      const title = resolveLocalizedLevelTitle(lv, rawTitleZh, rawTitleEn, lang);
      const base = tpl.level_up({ lv, title });
      if (meta.usedVoucher === 'level_discount_card' && Number(meta.savedAmount || 0) > 0) {
        const tags = BUFF_SUFFIX_I18N[lang] || BUFF_SUFFIX_I18N.en;
        return `${base} · ${tags.levelVoucher(Number(meta.savedAmount), symbol)}`;
      }
      return base;
    }
    case 'bounty_lock':
    case 'bounty_add':
    case 'bounty_won':
    case 'bump_thread':
    case 'resource_unlock_spend': {
      const title = extractBracketTitle(rawNote);
      return tpl[kind]({ title });
    }
    case 'highlight_thread': {
      const hMatch = /(\d+)\s*h/i.exec(rawNote);
      const hours = Number(meta.durationHours || hMatch?.[1] || 24);
      const title = extractBracketTitle(rawNote);
      return tpl.highlight_thread({ hours, title });
    }
    case 'resource_unlock_earn': {
      const uMatch = /@([a-zA-Z0-9_-]+)/.exec(rawNote);
      const username = item.counterparty?.displayName || item.counterparty?.username || uMatch?.[1] || '';
      const title = extractBracketTitle(rawNote);
      return tpl.resource_unlock_earn({ username, title });
    }
    case 'custom_seal': {
      const text = String(meta.text || extractCornerQuote(rawNote) || '');
      return tpl.custom_seal({ text });
    }
    case 'change_username': {
      const m = /@([a-zA-Z0-9_-]+)\s*→\s*@([a-zA-Z0-9_-]+)/.exec(rawNote);
      return tpl.change_username({ from: m?.[1] || '', to: m?.[2] || '' });
    }
    case 'game_quarry_win': {
      const zhPrize = extractCornerQuote(rawNote);
      const prizeKey = String(meta.prizeKey || PRIZE_ZH_TO_KEY[zhPrize] || '');
      const prizeLabel =
        (prizeKey && PRIZE_LABELS_I18N[prizeKey]?.[lang]) ||
        (prizeKey && PRIZE_LABELS_I18N[prizeKey]?.en) ||
        String(meta.prizeLabelEn || zhPrize || kindLabel);
      const payout = item.delta > 0 ? item.delta : 0;
      return tpl.game_quarry_win({ prize: prizeLabel, payout, symbol });
    }
    case 'game_codebreaker_win': {
      const stepMatch = /(\d+)\s*步/.exec(rawNote);
      const steps = Number(meta.steps || stepMatch?.[1] || 1);
      return tpl.game_codebreaker_win({ steps, payout: item.delta > 0 ? item.delta : 0, symbol });
    }
    case 'game_mines_bet': {
      const betMatch = /投入\s*(\d+)/.exec(rawNote);
      const minesMatch = /(\d+)\s*暗礁/.exec(rawNote);
      const bet = Number(meta.bet || betMatch?.[1] || Math.abs(item.delta));
      const mines = Number(meta.mineCount || minesMatch?.[1] || 5);
      return tpl.game_mines_bet({ bet, mines, symbol });
    }
    case 'game_mines_win': {
      const multMatch = /([\d.]+)×/.exec(rawNote);
      const mult = meta.multiplier || multMatch?.[1] || '';
      return tpl.game_mines_win({ mult, payout: item.delta > 0 ? item.delta : 0, symbol });
    }
    case 'game_wheel_bet': {
      const bet = Number(meta.bet || Math.abs(item.delta));
      return tpl.game_wheel_bet({ bet, symbol });
    }
    case 'game_wheel_win': {
      const segKey = String(meta.segmentKey || '');
      const label =
        (segKey && WHEEL_SEG_LABELS_I18N[segKey]?.[lang]) ||
        (lang === 'zh-TW' ? meta.labelZh : meta.labelEn) ||
        extractCornerQuote(rawNote) ||
        kindLabel;
      const mult = meta.multiplier ?? '';
      return tpl.game_wheel_win({ label, mult, payout: item.delta > 0 ? item.delta : 0, symbol });
    }
    case 'game_blackjack_bet': {
      const bet = Number(meta.bet || Math.abs(item.delta));
      return tpl.game_blackjack_bet({ bet, doubled: Boolean(meta.doubled), symbol });
    }
    case 'game_blackjack_win': {
      return tpl.game_blackjack_win({
        blackjack: meta.outcome === 'blackjack',
        payout: item.delta > 0 ? item.delta : 0,
        symbol,
      });
    }
    case 'game_blackjack_push': {
      return tpl.game_blackjack_push({ payout: item.delta > 0 ? item.delta : 0, symbol });
    }
    case 'game_hilo_bet': {
      const bet = Number(meta.bet || Math.abs(item.delta));
      return tpl.game_hilo_bet({ bet, symbol });
    }
    case 'game_hilo_win': {
      const streak = Number(meta.streak || 1);
      const mult = meta.multiplier || '';
      return tpl.game_hilo_win({ streak, mult, payout: item.delta > 0 ? item.delta : 0, symbol });
    }
    case 'uid_purchase': {
      const uidMatch = /UID\s+(\d+)/i.exec(rawNote);
      const uid = meta.uid || uidMatch?.[1] || '';
      return tpl.uid_purchase({ uid });
    }
    case 'onboarding_quest':
    case 'onboarding_complete': {
      return kindLabel;
    }
    case 'weekly_quest': {
      if (meta.weeklyBoosted) {
        const tags = BUFF_SUFFIX_I18N[lang] || BUFF_SUFFIX_I18N.en;
        return `${kindLabel} · ${tags.weeklyBoost}`;
      }
      return kindLabel;
    }
    default: {
      // Keep user-written messages (tips, admin adjustments, thread titles) or fall back to localized kind
      const tags = BUFF_SUFFIX_I18N[lang] || BUFF_SUFFIX_I18N.en;
      const couponSuffix =
        meta.couponUsed === 'shop_coupon_20' && Number(meta.couponSaved || 0) > 0
          ? ` · ${tags.shopCoupon(Number(meta.couponSaved), symbol)}`
          : '';
      const inkSuffix = meta.interactBoosted ? ` · ${tags.inkBoost}` : '';
      const title = extractBracketTitle(rawNote);
      if (title && /^[\u4e00-\u9fff]/.test(rawNote) && !['tip_sent', 'tip_received', 'admin_adjust'].includes(kind)) {
        return `${kindLabel} (${title})${inkSuffix}${couponSuffix}`;
      }
      if (!rawNote) return `${kindLabel}${inkSuffix}${couponSuffix}`;
      // Pure system Chinese notes without user custom content -> show clean localized kind label
      if (
        ['post_comment', 'circle_thread', 'circle_reply', 'reply_received', 'reaction_received', 'qa_accepted', 'thread_featured', 'guestbook_post', 'shop_purchase', 'frame_purchase', 'cosmetic_purchase', 'medal_purchase', 'bounty_refund'].includes(kind) &&
        /^[\u4e00-\u9fff]/.test(rawNote) &&
        lang !== 'zh-TW'
      ) {
        const quoted = extractCornerQuote(rawNote);
        if (quoted) return `${kindLabel} (${quoted})${inkSuffix}${couponSuffix}`;
        return `${kindLabel}${inkSuffix}${couponSuffix}`;
      }
      return `${rawNote}${inkSuffix}${couponSuffix}`;
    }
  }
}

export function formatLedgerItemDisplay(item, { lang = 'en', timezone = 'Asia/Shanghai', symbol = 'SS', siteUrl = 'https://example.com' } = {}) {
  const displayTime = formatLedgerTime(item.createdAt, timezone);
  const displayKind = getLedgerKindLabel(item.kind, lang);
  const displayCategory = getLedgerCategoryLabel(item.category, lang);
  const displayNote = formatLedgerDisplayNote(item, { lang, symbol });
  const absRefUrl = formatAbsoluteRefUrl(item.refUrl, siteUrl);
  const counterpartyLabel = item.counterparty
    ? item.counterparty.displayName && item.counterparty.displayName !== item.counterparty.username
      ? `${item.counterparty.displayName} (${item.counterparty.username})`
      : item.counterparty.username
    : '';
  return {
    displayTime,
    displayKind,
    displayCategory,
    displayNote,
    absRefUrl,
    counterpartyLabel,
  };
}
