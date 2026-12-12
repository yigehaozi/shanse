import type { Language } from './languages'

export interface PublicAiConfig {
  enabled: boolean
  handle: string
  displayName: string
  bio: string
  model: string
  showModelBadge: boolean
  scenes: {
    circles: boolean
    comments: boolean
    guestbook: boolean
  }
  minLevel: number
  cooldownSeconds: number
  dailyUserLimit: number
  coinCost: number
}

export interface AiTriggerResult {
  status: 'queued' | 'skipped' | 'disabled'
  invocationId?: string
  reason?: string
  retryAfterSec?: number
  minLevel?: number
  limit?: number
  coinCost?: number
  usedAiPass?: boolean
  balanceAfter?: number
  displayName?: string
  model?: string
}

export interface PendingAiInvocation {
  id: string
  scene: 'circle_thread' | 'circle_reply' | 'post_comment' | 'guestbook'
  sourceId: string
  parentId?: string | null
  status: 'pending' | 'generating' | 'completed' | 'failed' | 'cancelled'
  displayName?: string
  model?: string
  errorCode?: string
  coinCost?: number
  coinRefunded?: boolean
  createdAt: string
}

export interface AiInvocationPollResponse {
  invocation: {
    id: string
    scene: string
    threadId: string | null
    postId: string | null
    sourceId: string
    replyId: string | null
    status: 'pending' | 'generating' | 'completed' | 'failed' | 'cancelled'
    displayName: string
    model: string
    coinCost: number
    coinRefunded: boolean
    latencyMs: number
    errorCode: string
    createdAt: string
    completedAt: string | null
  }
}

export interface AiUiCopy {
  badgeLabel: string
  assistantTitle: string
  quickBtn: string
  quickBtnTipFree: (name: string) => string
  quickBtnTipPaid: (name: string, cost: number, symbol: string) => string
  quickBtnLoginTip: string
  mentionTagFree: string
  mentionTagPaid: (cost: number, symbol: string) => string
  thinkingLabel: string
  thinkingSub: (sec: number) => string
  replyHeaderNote: string
  generatedByModel: (model: string) => string
  toastQueued: (name: string) => string
  toastQueuedPaid: (name: string, cost: number, symbol: string) => string
  toastLoginRequired: string
  toastCooldown: (sec: number) => string
  toastLevelTooLow: (lv: number) => string
  toastUserDailyLimit: (limit: number) => string
  toastGlobalDailyLimit: string
  toastInsufficientCoins: (cost: number, symbol: string) => string
  toastFailed: string
  toastFailedRefunded: (cost: number, symbol: string) => string
  toastFailedWithReason: (reason: string) => string
  toastFailedRefundedWithReason: (reason: string, cost: number, symbol: string) => string
  failedTitle: string
  failedDismiss: string
  failedRetryHint: string
  failedRefundNote: (cost: number, symbol: string) => string
  failedReason: (errorCode?: string) => string
  notifAiReplyLabel: string
  hoverCardDescFallback: string
  hoverCardHint: string
}

type FailedReasonKey = 'empty' | 'timeout' | 'busy' | 'filtered' | 'unavailable' | 'generic'

function classifyAiErrorReasonKey(errorCode?: string): FailedReasonKey {
  switch (String(errorCode || '').trim()) {
    case 'ai_empty_response':
    case 'ai_reasoning_truncated':
      return 'empty'
    case 'ai_timeout':
      return 'timeout'
    case 'ai_rate_limited':
    case 'ai_bad_gateway':
      return 'busy'
    case 'ai_content_filtered':
      return 'filtered'
    case 'ai_auth_failed':
    case 'ai_not_configured':
      return 'unavailable'
    default:
      return 'generic'
  }
}

const AI_FAIL_REASONS: Record<Language, Record<FailedReasonKey, string>> = {
  zh: {
    empty: '模型未能生成有效正文内容，可重新 @ai 再试一次',
    timeout: '等待模型响应超时，请稍后再试',
    busy: '模型服务当前较忙或网络波动，请稍后再试',
    filtered: '生成内容未通过社区安全检查，未予展示',
    unavailable: '站点 AI 服务暂未就绪，请联系管理员检查配置',
    generic: '服务暂时遇到波动，请稍后重试',
  },
  'zh-TW': {
    empty: '模型未能產生有效正文內容，可重新 @ai 再試一次',
    timeout: '等待模型回應逾時，請稍後再試',
    busy: '模型服務目前繁忙或網路波動，請稍後再試',
    filtered: '產生內容未通過社群安全檢查，未予顯示',
    unavailable: '站點 AI 服務尚未就緒，請聯繫管理員檢查設定',
    generic: '服務暫時遇到波動，請稍後重試',
  },
  en: {
    empty: 'The model returned no usable reply text — try mentioning @ai again',
    timeout: 'The model took too long to respond — please try again shortly',
    busy: 'The AI service is temporarily busy — please retry in a moment',
    filtered: 'The generated draft did not pass community safety checks',
    unavailable: 'The site AI service is currently unavailable',
    generic: 'A temporary service hiccup occurred — please try again later',
  },
  ja: {
    empty: 'モデルが有効な本文を生成できませんでした。再度 @ai でお試しください',
    timeout: 'モデルの応答がタイムアウトしました。しばらくしてからお試しください',
    busy: 'AI サービスが一時的に混雑しています。少し待ってから再試行してください',
    filtered: '生成内容がコミュニティの安全基準を満たさなかったため非表示になりました',
    unavailable: 'サイトの AI サービスは現在利用できません',
    generic: '一時的な接続エラーが発生しました。時間をおいて再試行してください',
  },
  ko: {
    empty: '모델이 유효한 답변을 생성하지 못했습니다. @ai로 다시 시도해 주세요',
    timeout: '모델 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요',
    busy: 'AI 서비스가 일시적으로 혼잡합니다. 잠시 후 다시 시도해 주세요',
    filtered: '생성된 내용이 커뮤니티 안전 기준을 통과하지 못했습니다',
    unavailable: '사이트 AI 서비스를 현재 사용할 수 없습니다',
    generic: '일시적인 서비스 오류가 발생했습니다. 잠시 후 다시 시도해 주세요',
  },
  ru: {
    empty: 'Модель не вернула готовый текст ответа — попробуйте упомянуть @ai ещё раз',
    timeout: 'Превышено время ожидания ответа модели — повторите позже',
    busy: 'AI-сервис временно перегружен — попробуйте через минуту',
    filtered: 'Черновик ответа не прошёл проверку безопасности сообщества',
    unavailable: 'AI-сервис сайта временно недоступен',
    generic: 'Произошёл временный сбой сервиса — попробуйте позже',
  },
  fr: {
    empty: 'Le modèle n’a produit aucun texte exploitable — réessayez avec @ai',
    timeout: 'Délai d’attente dépassé pour la réponse du modèle — réessayez bientôt',
    busy: 'Le service IA est momentanément saturé — réessayez dans un instant',
    filtered: 'La réponse générée n’a pas passé le contrôle de sécurité',
    unavailable: 'Le service IA du site est temporairement indisponible',
    generic: 'Un incident temporaire est survenu — veuillez réessayer',
  },
  de: {
    empty: 'Das Modell hat keinen verwertbaren Antworttext geliefert — bitte erneut @ai erwähnen',
    timeout: 'Zeitüberschreitung bei der Modellantwort — bitte gleich erneut versuchen',
    busy: 'Der KI-Dienst ist derzeit ausgelastet — bitte kurz warten und erneut testen',
    filtered: 'Der Entwurf hat die Sicherheitsprüfung der Community nicht bestanden',
    unavailable: 'Der KI-Dienst der Website ist derzeit nicht verfügbar',
    generic: 'Vorübergehende Dienststörung — bitte später erneut versuchen',
  },
  es: {
    empty: 'El modelo no devolvió texto útil — vuelve a mencionar @ai para reintentar',
    timeout: 'Se agotó el tiempo de espera del modelo — inténtalo de nuevo en breve',
    busy: 'El servicio de IA está ocupado temporalmente — reintenta en un momento',
    filtered: 'El borrador generado no superó los controles de seguridad de la comunidad',
    unavailable: 'El servicio de IA del sitio no está disponible en este momento',
    generic: 'Ocurrió una incidencia temporal — inténtalo más tarde',
  },
  pt: {
    empty: 'O modelo não gerou texto utilizável — mencione @ai novamente para tentar outra vez',
    timeout: 'Tempo limite excedido aguardando o modelo — tente novamente em breve',
    busy: 'O serviço de IA está temporariamente ocupado — tente novamente em instantes',
    filtered: 'O rascunho gerado não passou na verificação de segurança da comunidade',
    unavailable: 'O serviço de IA do site está indisponível no momento',
    generic: 'Ocorreu uma instabilidade temporária — tente novamente mais tarde',
  },
}

const reasonLookup = (lang: Language) => (errorCode?: string) =>
  AI_FAIL_REASONS[lang][classifyAiErrorReasonKey(errorCode)]

const AI_UI_I18N: Record<Language, AiUiCopy> = {
  zh: {
    badgeLabel: 'AI',
    assistantTitle: '知山',
    quickBtn: '@AI 助手',
    quickBtnTipFree: (name) => `点击插入 @ai 召唤 ${name}（免费）`,
    quickBtnTipPaid: (name, cost, sym) => `点击插入 @ai 召唤 ${name}（每次 ${cost} ${sym}，失败自动退还）`,
    quickBtnLoginTip: '登录后即可 @ai 召唤站内智能助手',
    mentionTagFree: 'AI · 免费',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: '正在思考并组织回复…',
    thinkingSub: (sec) => `已耗时 ${sec}s · 完成后自动展示`,
    replyHeaderNote: 'AI 智能回应',
    generatedByModel: (m) => `模型 · ${m}`,
    toastQueued: (name) => `已召唤 ${name}，正在后台生成回复…`,
    toastQueuedPaid: (name, cost, sym) => `已召唤 ${name}（-${cost} ${sym}），正在生成回复…`,
    toastLoginRequired: '内容已提交 · 登录后即可使用 @ai 智能助手',
    toastCooldown: (sec) => `内容已发布 · @ai 冷却中，请 ${sec} 秒后再试`,
    toastLevelTooLow: (lv) => `内容已发布 · 使用 @ai 需达到 LV.${lv}`,
    toastUserDailyLimit: (limit) => `内容已发布 · 你今日 @ai 次数已达上限（${limit} 次）`,
    toastGlobalDailyLimit: '内容已发布 · 今日全站 @ai 额度已用完，请明日再试',
    toastInsufficientCoins: (cost, sym) => `内容已发布 · 召唤 @ai 需 ${cost} ${sym}，当前余额不足`,
    toastFailed: 'AI 助手本次未能完成回复，请稍后重试',
    toastFailedRefunded: (cost, sym) => `AI 助手本次未能完成回复，已自动退还 ${cost} ${sym}`,
    toastFailedWithReason: (reason) => `AI 回复未完成：${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `AI 回复未完成（${reason}），已自动退还 ${cost} ${sym}`,
    failedTitle: '本次未能完成回复',
    failedDismiss: '关闭失败提示',
    failedRetryHint: '仅对你本人可见 · 可重新 @ai 发起提问',
    failedRefundNote: (cost, sym) => `已自动原路退还 ${cost} ${sym} · 仅对你本人可见`,
    failedReason: reasonLookup('zh'),
    notifAiReplyLabel: 'AI 回复',
    hoverCardDescFallback: '站内智能协作助手，输入 @ai 即可基于当前上下文协助解答。',
    hoverCardHint: '支持在已开启场景中输入 @ai 提问并多轮追问',
  },
  'zh-TW': {
    badgeLabel: 'AI',
    assistantTitle: '知山',
    quickBtn: '@AI 助手',
    quickBtnTipFree: (name) => `點擊插入 @ai 召喚 ${name}（免費）`,
    quickBtnTipPaid: (name, cost, sym) => `點擊插入 @ai 召喚 ${name}（每次 ${cost} ${sym}，失敗自動退還）`,
    quickBtnLoginTip: '登入後即可 @ai 召喚站內智慧助手',
    mentionTagFree: 'AI · 免費',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: '正在思考並整理回覆…',
    thinkingSub: (sec) => `已耗時 ${sec}s · 完成後自動顯示`,
    replyHeaderNote: 'AI 智慧回應',
    generatedByModel: (m) => `模型 · ${m}`,
    toastQueued: (name) => `已召喚 ${name}，正在後台生成回覆…`,
    toastQueuedPaid: (name, cost, sym) => `已召喚 ${name}（-${cost} ${sym}），正在生成回覆…`,
    toastLoginRequired: '內容已提交 · 登入後即可使用 @ai 智慧助手',
    toastCooldown: (sec) => `內容已發布 · @ai 冷卻中，請 ${sec} 秒後再試`,
    toastLevelTooLow: (lv) => `內容已發布 · 使用 @ai 需達到 LV.${lv}`,
    toastUserDailyLimit: (limit) => `內容已發布 · 你今日 @ai 次數已達上限（${limit} 次）`,
    toastGlobalDailyLimit: '內容已發布 · 今日全站 @ai 額度已用完，請明日再試',
    toastInsufficientCoins: (cost, sym) => `內容已發布 · 召喚 @ai 需 ${cost} ${sym}，目前餘額不足`,
    toastFailed: 'AI 助手本次未能完成回覆，請稍後重試',
    toastFailedRefunded: (cost, sym) => `AI 助手本次未能完成回覆，已自動退還 ${cost} ${sym}`,
    toastFailedWithReason: (reason) => `AI 回覆未完成：${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `AI 回覆未完成（${reason}），已自動退還 ${cost} ${sym}`,
    failedTitle: '本次未能完成回覆',
    failedDismiss: '關閉失敗提示',
    failedRetryHint: '僅對你本人可見 · 可重新 @ai 發起提問',
    failedRefundNote: (cost, sym) => `已自動原路退還 ${cost} ${sym} · 僅對你本人可見`,
    failedReason: reasonLookup('zh-TW'),
    notifAiReplyLabel: 'AI 回覆',
    hoverCardDescFallback: '站內智慧協作助手，輸入 @ai 即可依據目前上下文協助解答。',
    hoverCardHint: '支援在已開啟場景中輸入 @ai 提問並多輪追問',
  },
  en: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `Insert @ai to ask ${name} (Free)`,
    quickBtnTipPaid: (name, cost, sym) => `Insert @ai to ask ${name} (${cost} ${sym} per query, auto-refunded on error)`,
    quickBtnLoginTip: 'Sign in to summon @ai assistant',
    mentionTagFree: 'AI · Free',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: 'Thinking and drafting a reply…',
    thinkingSub: (sec) => `${sec}s elapsed · appears automatically`,
    replyHeaderNote: 'AI Response',
    generatedByModel: (m) => `Model · ${m}`,
    toastQueued: (name) => `Summoned ${name}, generating a reply…`,
    toastQueuedPaid: (name, cost, sym) => `Summoned ${name} (-${cost} ${sym}), generating a reply…`,
    toastLoginRequired: 'Posted · Sign in to summon the @ai assistant',
    toastCooldown: (sec) => `Posted · @ai is cooling down, retry in ${sec}s`,
    toastLevelTooLow: (lv) => `Posted · Reaching LV.${lv} is required to use @ai`,
    toastUserDailyLimit: (limit) => `Posted · Daily @ai limit reached (${limit}/day)`,
    toastGlobalDailyLimit: 'Posted · Site-wide daily @ai quota is exhausted',
    toastInsufficientCoins: (cost, sym) => `Posted · Calling @ai requires ${cost} ${sym}`,
    toastFailed: 'AI assistant could not complete this reply',
    toastFailedRefunded: (cost, sym) => `AI reply failed; ${cost} ${sym} has been automatically refunded`,
    toastFailedWithReason: (reason) => `AI reply failed: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `AI reply failed (${reason}); ${cost} ${sym} refunded`,
    failedTitle: 'Reply could not be completed',
    failedDismiss: 'Dismiss failure notice',
    failedRetryHint: 'Visible only to you · Mention @ai again to retry',
    failedRefundNote: (cost, sym) => `${cost} ${sym} refunded automatically · Visible only to you`,
    failedReason: reasonLookup('en'),
    notifAiReplyLabel: 'AI Reply',
    hoverCardDescFallback: 'Built-in community AI assistant. Mention @ai to ask questions with full thread context.',
    hoverCardHint: 'Mention @ai in enabled spaces for multi-turn Q&A',
  },
  ja: {
    badgeLabel: 'AI',
    assistantTitle: '知山',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `@ai を挿入して ${name} に質問（無料）`,
    quickBtnTipPaid: (name, cost, sym) => `@ai を挿入して ${name} に質問（1回 ${cost} ${sym}・失敗時は自動返金）`,
    quickBtnLoginTip: 'ログインすると @ai アシスタントを利用できます',
    mentionTagFree: 'AI · 無料',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: '回答を生成しています…',
    thinkingSub: (sec) => `${sec}秒経過 · 完了後に自動表示`,
    replyHeaderNote: 'AI 回答',
    generatedByModel: (m) => `モデル · ${m}`,
    toastQueued: (name) => `${name} を呼び出しました。回答を生成中…`,
    toastQueuedPaid: (name, cost, sym) => `${name} を呼び出しました（-${cost} ${sym}）。回答を生成中…`,
    toastLoginRequired: '投稿しました · @ai の利用にはログインが必要です',
    toastCooldown: (sec) => `投稿しました · @ai はクールダウン中です（残り ${sec} 秒）`,
    toastLevelTooLow: (lv) => `投稿しました · @ai の利用には LV.${lv} 以上が必要です`,
    toastUserDailyLimit: (limit) => `投稿しました · 本日の @ai 利用上限（${limit} 回）に達しました`,
    toastGlobalDailyLimit: '投稿しました · 本日のサイト全体の @ai 上限に達しました',
    toastInsufficientCoins: (cost, sym) => `投稿しました · @ai の呼び出しには ${cost} ${sym} が必要です`,
    toastFailed: 'AI アシスタントの回答生成に失敗しました',
    toastFailedRefunded: (cost, sym) => `AI 回答に失敗したため ${cost} ${sym} を自動返金しました`,
    toastFailedWithReason: (reason) => `AI 回答未完了：${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `AI 回答未完了（${reason}）・${cost} ${sym} を自動返金しました`,
    failedTitle: '回答を完了できませんでした',
    failedDismiss: 'エラー通知を閉じる',
    failedRetryHint: 'ご本人のみに表示 · 再度 @ai で質問できます',
    failedRefundNote: (cost, sym) => `${cost} ${sym} を自動返金済み · ご本人のみに表示`,
    failedReason: reasonLookup('ja'),
    notifAiReplyLabel: 'AI 返信',
    hoverCardDescFallback: 'コミュニティ内蔵の AI アシスタント。@ai と入力して文脈に沿った質問ができます。',
    hoverCardHint: '有効な場所で @ai とメンションすると続けて質問できます',
  },
  ko: {
    badgeLabel: 'AI',
    assistantTitle: '지산',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `@ai 입력하여 ${name} 호출 (무료)`,
    quickBtnTipPaid: (name, cost, sym) => `@ai 입력하여 ${name} 호출 (회당 ${cost} ${sym}, 실패 시 자동 환불)`,
    quickBtnLoginTip: '로그인 후 @ai 어시스턴트를 호출할 수 있습니다',
    mentionTagFree: 'AI · 무료',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: '답변을 생각하고 있습니다…',
    thinkingSub: (sec) => `${sec}초 경과 · 완료 시 자동 표시`,
    replyHeaderNote: 'AI 응답',
    generatedByModel: (m) => `모델 · ${m}`,
    toastQueued: (name) => `${name}을(를) 호출했습니다. 답변 생성 중…`,
    toastQueuedPaid: (name, cost, sym) => `${name} 호출됨 (-${cost} ${sym}). 답변 생성 중…`,
    toastLoginRequired: '등록되었습니다 · @ai 기능은 로그인 후 이용할 수 있습니다',
    toastCooldown: (sec) => `등록되었습니다 · @ai 쿨다운 중입니다 (${sec}초 후 재시도)`,
    toastLevelTooLow: (lv) => `등록되었습니다 · @ai 사용은 LV.${lv} 이상 필요합니다`,
    toastUserDailyLimit: (limit) => `등록되었습니다 · 오늘 @ai 사용 한도(${limit}회)에 도달했습니다`,
    toastGlobalDailyLimit: '등록되었습니다 · 오늘 사이트 전체 @ai 한도가 소진되었습니다',
    toastInsufficientCoins: (cost, sym) => `등록되었습니다 · @ai 호출에 ${cost} ${sym}가 필요합니다`,
    toastFailed: 'AI 어시스턴트가 답변을 완료하지 못했습니다',
    toastFailedRefunded: (cost, sym) => `AI 답변 실패로 ${cost} ${sym}가 자동 환불되었습니다`,
    toastFailedWithReason: (reason) => `AI 답변 실패: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `AI 답변 실패 (${reason}) · ${cost} ${sym} 자동 환불됨`,
    failedTitle: '답변을 완료하지 못했습니다',
    failedDismiss: '실패 알림 닫기',
    failedRetryHint: '본인에게만 표시됨 · @ai를 다시 입력해 재시도하세요',
    failedRefundNote: (cost, sym) => `${cost} ${sym} 자동 환불됨 · 본인에게만 표시됨`,
    failedReason: reasonLookup('ko'),
    notifAiReplyLabel: 'AI 답변',
    hoverCardDescFallback: '커뮤니티 내장 AI 어시스턴트입니다. @ai를 언급해 맥락에 맞게 질문하세요.',
    hoverCardHint: '활성화된 공간에서 @ai로 연속 질문이 가능합니다',
  },
  ru: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `Вставить @ai для вопроса ${name} (бесплатно)`,
    quickBtnTipPaid: (_name, cost, sym) => `Вставить @ai (${cost} ${sym} за запрос, возврат при сбое)`,
    quickBtnLoginTip: 'Войдите, чтобы обращаться к @ai',
    mentionTagFree: 'AI · Бесплатно',
    mentionTagPaid: (cost, sym) => `AI · ${cost} ${sym}`,
    thinkingLabel: 'Обдумывает ответ…',
    thinkingSub: (sec) => `${sec} с · появится автоматически`,
    replyHeaderNote: 'Ответ AI',
    generatedByModel: (m) => `Модель · ${m}`,
    toastQueued: (name) => `Запрос отправлен ${name}, формируем ответ…`,
    toastQueuedPaid: (name, cost, sym) => `Запрос ${name} (-${cost} ${sym}), формируем ответ…`,
    toastLoginRequired: 'Опубликовано · Войдите для использования @ai',
    toastCooldown: (sec) => `Опубликовано · Пауза @ai, повторите через ${sec} с`,
    toastLevelTooLow: (lv) => `Опубликовано · Для @ai требуется уровень LV.${lv}`,
    toastUserDailyLimit: (limit) => `Опубликовано · Достигнут дневной лимит @ai (${limit})`,
    toastGlobalDailyLimit: 'Опубликовано · Дневная квота @ai сайта исчерпана',
    toastInsufficientCoins: (cost, sym) => `Опубликовано · Для @ai нужно ${cost} ${sym}`,
    toastFailed: 'AI-ассистент не смог сформировать ответ',
    toastFailedRefunded: (cost, sym) => `Ошибка AI; ${cost} ${sym} возвращены автоматически`,
    toastFailedWithReason: (reason) => `Ответ AI не получен: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `Ответ AI не получен (${reason}); ${cost} ${sym} возвращены`,
    failedTitle: 'Не удалось завершить ответ',
    failedDismiss: 'Скрыть уведомление',
    failedRetryHint: 'Видно только вам · Повторите запрос с @ai',
    failedRefundNote: (cost, sym) => `${cost} ${sym} возвращены автоматически · Видно только вам`,
    failedReason: reasonLookup('ru'),
    notifAiReplyLabel: 'Ответ AI',
    hoverCardDescFallback: 'Встроенный AI-помощник сообщества. Упомяните @ai, чтобы задать вопрос.',
    hoverCardHint: 'Поддерживает диалог по контексту при упоминании @ai',
  },
  fr: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `Insérer @ai pour interroger ${name} (Gratuit)`,
    quickBtnTipPaid: (_name, cost, sym) => `Insérer @ai (${cost} ${sym}/requête, remboursé si échec)`,
    quickBtnLoginTip: 'Connectez-vous pour mentionner @ai',
    mentionTagFree: 'IA · Gratuit',
    mentionTagPaid: (cost, sym) => `IA · ${cost} ${sym}`,
    thinkingLabel: 'Réflexion et rédaction en cours…',
    thinkingSub: (sec) => `${sec}s écoulées · affichage automatique`,
    replyHeaderNote: 'Réponse IA',
    generatedByModel: (m) => `Modèle · ${m}`,
    toastQueued: (name) => `${name} sollicité, génération de la réponse…`,
    toastQueuedPaid: (name, cost, sym) => `${name} sollicité (-${cost} ${sym}), génération…`,
    toastLoginRequired: 'Publié · Connectez-vous pour utiliser @ai',
    toastCooldown: (sec) => `Publié · @ai en pause, réessayez dans ${sec}s`,
    toastLevelTooLow: (lv) => `Publié · Niveau LV.${lv} requis pour @ai`,
    toastUserDailyLimit: (limit) => `Publié · Limite quotidienne @ai atteinte (${limit}/j)`,
    toastGlobalDailyLimit: 'Publié · Quota quotidien global @ai atteint',
    toastInsufficientCoins: (cost, sym) => `Publié · @ai requiert ${cost} ${sym}`,
    toastFailed: 'L’assistant IA n’a pas pu répondre',
    toastFailedRefunded: (cost, sym) => `Échec IA ; ${cost} ${sym} remboursés automatiquement`,
    toastFailedWithReason: (reason) => `Réponse IA échouée : ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `Réponse IA échouée (${reason}) ; ${cost} ${sym} remboursés`,
    failedTitle: 'Réponse non finalisée',
    failedDismiss: 'Fermer l’avis d’échec',
    failedRetryHint: 'Visible uniquement par vous · Réessayez avec @ai',
    failedRefundNote: (cost, sym) => `${cost} ${sym} remboursés · Visible uniquement par vous`,
    failedReason: reasonLookup('fr'),
    notifAiReplyLabel: 'Réponse IA',
    hoverCardDescFallback: 'Assistant IA intégré à la communauté. Mentionnez @ai pour poser vos questions.',
    hoverCardHint: 'Mentionnez @ai dans les espaces activés pour dialoguer',
  },
  de: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `@ai einfügen, um ${name} zu fragen (Kostenlos)`,
    quickBtnTipPaid: (_name, cost, sym) => `@ai einfügen (${cost} ${sym}/Anfrage, Erstattung bei Fehler)`,
    quickBtnLoginTip: 'Anmelden, um @ai zu nutzen',
    mentionTagFree: 'KI · Frei',
    mentionTagPaid: (cost, sym) => `KI · ${cost} ${sym}`,
    thinkingLabel: 'Denkt nach und verfasst Antwort…',
    thinkingSub: (sec) => `${sec}s vergangen · erscheint automatisch`,
    replyHeaderNote: 'KI-Antwort',
    generatedByModel: (m) => `Modell · ${m}`,
    toastQueued: (name) => `${name} gerufen, Antwort wird erstellt…`,
    toastQueuedPaid: (name, cost, sym) => `${name} gerufen (-${cost} ${sym}), Antwort wird erstellt…`,
    toastLoginRequired: 'Veröffentlicht · Für @ai bitte anmelden',
    toastCooldown: (sec) => `Veröffentlicht · @ai-Abklingzeit, in ${sec}s erneut versuchen`,
    toastLevelTooLow: (lv) => `Veröffentlicht · Für @ai ist LV.${lv} erforderlich`,
    toastUserDailyLimit: (limit) => `Veröffentlicht · Tageslimit für @ai erreicht (${limit})`,
    toastGlobalDailyLimit: 'Veröffentlicht · Globales Tageskontingent für @ai erschöpft',
    toastInsufficientCoins: (cost, sym) => `Veröffentlicht · @ai kostet ${cost} ${sym}`,
    toastFailed: 'KI-Assistent konnte keine Antwort erstellen',
    toastFailedRefunded: (cost, sym) => `KI-Antwort fehlgeschlagen; ${cost} ${sym} erstattet`,
    toastFailedWithReason: (reason) => `KI-Antwort fehlgeschlagen: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `KI-Antwort fehlgeschlagen (${reason}); ${cost} ${sym} erstattet`,
    failedTitle: 'Antwort konnte nicht abgeschlossen werden',
    failedDismiss: 'Fehlerhinweis schließen',
    failedRetryHint: 'Nur für dich sichtbar · Mit @ai erneut versuchen',
    failedRefundNote: (cost, sym) => `${cost} ${sym} automatisch erstattet · Nur für dich sichtbar`,
    failedReason: reasonLookup('de'),
    notifAiReplyLabel: 'KI-Antwort',
    hoverCardDescFallback: 'Integrierter Community-KI-Assistent. Erwähne @ai für kontextbezogene Hilfe.',
    hoverCardHint: 'Erwähne @ai in aktivierten Bereichen für Folgefragen',
  },
  es: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `Insertar @ai para consultar a ${name} (Gratis)`,
    quickBtnTipPaid: (_name, cost, sym) => `Insertar @ai (${cost} ${sym}/consulta, reembolso si falla)`,
    quickBtnLoginTip: 'Inicia sesión para invocar a @ai',
    mentionTagFree: 'IA · Gratis',
    mentionTagPaid: (cost, sym) => `IA · ${cost} ${sym}`,
    thinkingLabel: 'Pensando y redactando respuesta…',
    thinkingSub: (sec) => `${sec}s · aparecerá automáticamente`,
    replyHeaderNote: 'Respuesta IA',
    generatedByModel: (m) => `Modelo · ${m}`,
    toastQueued: (name) => `Se invocó a ${name}, generando respuesta…`,
    toastQueuedPaid: (name, cost, sym) => `Se invocó a ${name} (-${cost} ${sym}), generando…`,
    toastLoginRequired: 'Publicado · Inicia sesión para usar @ai',
    toastCooldown: (sec) => `Publicado · @ai en enfriamiento, reintenta en ${sec}s`,
    toastLevelTooLow: (lv) => `Publicado · Se requiere LV.${lv} para usar @ai`,
    toastUserDailyLimit: (limit) => `Publicado · Límite diario de @ai alcanzado (${limit})`,
    toastGlobalDailyLimit: 'Publicado · Cuota diaria global de @ai agotada',
    toastInsufficientCoins: (cost, sym) => `Publicado · Invocar @ai requiere ${cost} ${sym}`,
    toastFailed: 'El asistente IA no pudo completar la respuesta',
    toastFailedRefunded: (cost, sym) => `Fallo de IA; se reembolsaron ${cost} ${sym}`,
    toastFailedWithReason: (reason) => `No se completó la respuesta IA: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `Fallo de IA (${reason}); se reembolsaron ${cost} ${sym}`,
    failedTitle: 'No se pudo completar la respuesta',
    failedDismiss: 'Cerrar aviso de fallo',
    failedRetryHint: 'Visible solo para ti · Vuelve a mencionar @ai',
    failedRefundNote: (cost, sym) => `${cost} ${sym} reembolsados · Visible solo para ti`,
    failedReason: reasonLookup('es'),
    notifAiReplyLabel: 'Respuesta IA',
    hoverCardDescFallback: 'Asistente IA integrado de la comunidad. Menciona @ai para preguntar con contexto.',
    hoverCardHint: 'Menciona @ai en espacios habilitados para continuar la charla',
  },
  pt: {
    badgeLabel: 'AI',
    assistantTitle: 'Zhishan',
    quickBtn: '@AI',
    quickBtnTipFree: (name) => `Inserir @ai para perguntar a ${name} (Grátis)`,
    quickBtnTipPaid: (_name, cost, sym) => `Inserir @ai (${cost} ${sym}/consulta, reembolso em erro)`,
    quickBtnLoginTip: 'Faça login para acionar @ai',
    mentionTagFree: 'IA · Grátis',
    mentionTagPaid: (cost, sym) => `IA · ${cost} ${sym}`,
    thinkingLabel: 'Pensando e preparando resposta…',
    thinkingSub: (sec) => `${sec}s · aparecerá automaticamente`,
    replyHeaderNote: 'Resposta IA',
    generatedByModel: (m) => `Modelo · ${m}`,
    toastQueued: (name) => `${name} acionado, gerando resposta…`,
    toastQueuedPaid: (name, cost, sym) => `${name} acionado (-${cost} ${sym}), gerando…`,
    toastLoginRequired: 'Publicado · Faça login para usar @ai',
    toastCooldown: (sec) => `Publicado · @ai em espera, tente em ${sec}s`,
    toastLevelTooLow: (lv) => `Publicado · É necessário LV.${lv} para usar @ai`,
    toastUserDailyLimit: (limit) => `Publicado · Limite diário de @ai atingido (${limit})`,
    toastGlobalDailyLimit: 'Publicado · Cota diária global de @ai esgotada',
    toastInsufficientCoins: (cost, sym) => `Publicado · Acionar @ai exige ${cost} ${sym}`,
    toastFailed: 'O assistente IA não conseguiu responder',
    toastFailedRefunded: (cost, sym) => `Falha na IA; ${cost} ${sym} estornados automaticamente`,
    toastFailedWithReason: (reason) => `Resposta IA não concluída: ${reason}`,
    toastFailedRefundedWithReason: (reason, cost, sym) => `Falha na IA (${reason}); ${cost} ${sym} estornados`,
    failedTitle: 'Não foi possível concluir a resposta',
    failedDismiss: 'Fechar aviso de falha',
    failedRetryHint: 'Visível apenas para você · Mencione @ai novamente',
    failedRefundNote: (cost, sym) => `${cost} ${sym} estornados · Visível apenas para você`,
    failedReason: reasonLookup('pt'),
    notifAiReplyLabel: 'Resposta IA',
    hoverCardDescFallback: 'Assistente IA integrado à comunidade. Mencione @ai para tirar dúvidas.',
    hoverCardHint: 'Mencione @ai em espaços ativados para perguntas contínuas',
  },
}

export function getAiUiCopy(language: Language): AiUiCopy {
  return AI_UI_I18N[language] || AI_UI_I18N.en
}

export function resolveAiTriggerFeedback(
  trigger: AiTriggerResult | null | undefined,
  language: Language,
  symbol = 'SS',
): { kind: 'info' | 'warning'; message: string } | null {
  if (!trigger || trigger.status === 'disabled') return null
  const c = getAiUiCopy(language)
  const name = trigger.displayName || c.assistantTitle
  if (trigger.status === 'queued') {
    const cost = Number(trigger.coinCost || 0)
    return {
      kind: 'info',
      message: cost > 0 ? c.toastQueuedPaid(name, cost, symbol) : c.toastQueued(name),
    }
  }
  switch (trigger.reason) {
    case 'login_required':
      return { kind: 'warning', message: c.toastLoginRequired }
    case 'cooldown':
      return { kind: 'warning', message: c.toastCooldown(Math.max(1, Number(trigger.retryAfterSec || 1))) }
    case 'level_too_low':
      return { kind: 'warning', message: c.toastLevelTooLow(Number(trigger.minLevel || 1)) }
    case 'user_daily_limit':
      return { kind: 'warning', message: c.toastUserDailyLimit(Number(trigger.limit || 10)) }
    case 'global_daily_limit':
      return { kind: 'warning', message: c.toastGlobalDailyLimit }
    case 'insufficient_coins':
      return { kind: 'warning', message: c.toastInsufficientCoins(Number(trigger.coinCost || 0), symbol) }
    default:
      return null
  }
}

export async function fetchAiInvocationStatus(id: string): Promise<AiInvocationPollResponse | null> {
  try {
    const res = await fetch(`/api/ai/invocations/${encodeURIComponent(id)}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    return (await res.json()) as AiInvocationPollResponse
  } catch {
    return null
  }
}
