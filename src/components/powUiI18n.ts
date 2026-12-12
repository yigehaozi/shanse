import type { Language } from '../utils/languages'

export interface PowUiCopy {
  idle: string
  solving: string
  verified: string
  expired: string
  failed: string
  privacyTip: string
  reverifyAria: string
  toastRequired: string
  toastExpired: string
  toastReplayed: string
  toastInvalid: string
  toastNetwork: string
}

const COPY: Record<Language, PowUiCopy> = {
  zh: {
    idle: '点击进行人机验证',
    solving: '正在安全验证',
    verified: '已通过人机验证',
    expired: '验证已过期，点击重新验证',
    failed: '验证失败，点击重试',
    privacyTip: '隐私保护人机验证 · 零追踪 · 零 Cookie',
    reverifyAria: '重新进行人机验证',
    toastRequired: '请先完成人机验证再提交',
    toastExpired: '人机验证已过期，请点击重新验证',
    toastReplayed: '验证票据已失效，请重新验证后再提交',
    toastInvalid: '人机验证未通过，请重新验证',
    toastNetwork: '验证服务暂不可用，请重试',
  },
  'zh-TW': {
    idle: '點擊進行人機驗證',
    solving: '正在安全驗證',
    verified: '已通過人機驗證',
    expired: '驗證已過期，點擊重新驗證',
    failed: '驗證失敗，點擊重試',
    privacyTip: '隱私保護人機驗證 · 零追蹤 · 零 Cookie',
    reverifyAria: '重新進行人機驗證',
    toastRequired: '請先完成人機驗證再提交',
    toastExpired: '人機驗證已過期，請點擊重新驗證',
    toastReplayed: '驗證票據已失效，請重新驗證後再提交',
    toastInvalid: '人機驗證未通過，請重新驗證',
    toastNetwork: '驗證服務暫不可用，請重試',
  },
  en: {
    idle: 'Verify you are human',
    solving: 'Verifying',
    verified: 'Human verified',
    expired: 'Verification expired, click to retry',
    failed: 'Verification failed, click to retry',
    privacyTip: 'Privacy-first human verification · Zero tracking · No cookies',
    reverifyAria: 'Run human verification again',
    toastRequired: 'Please complete the human verification before submitting.',
    toastExpired: 'Human verification expired. Please verify again.',
    toastReplayed: 'Verification token already used. Please verify again.',
    toastInvalid: 'Human verification failed. Please try again.',
    toastNetwork: 'Could not reach verification service. Please retry.',
  },
  ja: {
    idle: 'クリックして人間であることを確認',
    solving: '確認中',
    verified: '人間確認が完了しました',
    expired: '検証の有効期限が切れました。再試行してください',
    failed: '検証に失敗しました。クリックして再試行',
    privacyTip: 'プライバシー保護型人間確認 · トラッキングなし · Cookie 不使用',
    reverifyAria: '人間確認をやり直す',
    toastRequired: '送信する前に人間確認を完了してください',
    toastExpired: '人間確認の期限が切れました。もう一度確認してください',
    toastReplayed: '検証トークンは使用済みです。もう一度確認してください',
    toastInvalid: '人間確認に失敗しました。もう一度お試しください',
    toastNetwork: '検証サービスに接続できませんでした。再試行してください',
  },
  ko: {
    idle: '클릭하여 사람인지 확인',
    solving: '확인 중',
    verified: '사람 확인 완료',
    expired: '인증이 만료되었습니다. 다시 클릭하세요',
    failed: '인증에 실패했습니다. 클릭하여 재시도',
    privacyTip: '개인정보 보호 사람 확인 · 추적 없음 · 쿠키 미사용',
    reverifyAria: '사람 확인 다시 실행',
    toastRequired: '제출하기 전에 사람 확인을 완료해 주세요',
    toastExpired: '사람 확인이 만료되었습니다. 다시 확인해 주세요',
    toastReplayed: '인증 토큰이 이미 사용되었습니다. 다시 확인해 주세요',
    toastInvalid: '사람 확인에 실패했습니다. 다시 시도해 주세요',
    toastNetwork: '인증 서버에 연결할 수 없습니다. 다시 시도해 주세요',
  },
  ru: {
    idle: 'Подтвердите, что вы человек',
    solving: 'Проверка',
    verified: 'Проверка пройдена',
    expired: 'Срок проверки истёк, нажмите для повтора',
    failed: 'Ошибка проверки, нажмите для повтора',
    privacyTip: 'Приватная проверка на человека · Без трекинга и Cookie',
    reverifyAria: 'Пройти проверку повторно',
    toastRequired: 'Сначала пройдите проверку на человека перед отправкой',
    toastExpired: 'Срок действия проверки истёк, пройдите её снова',
    toastReplayed: 'Токен проверки уже использован, пройдите проверку снова',
    toastInvalid: 'Проверка не пройдена, попробуйте ещё раз',
    toastNetwork: 'Не удалось связаться со службой проверки, повторите попытку',
  },
  fr: {
    idle: 'Vérifier que vous êtes humain',
    solving: 'Vérification',
    verified: 'Vérification réussie',
    expired: 'Vérification expirée, cliquez pour réessayer',
    failed: 'Échec de la vérification, cliquez pour réessayer',
    privacyTip: 'Vérification humaine privée · Sans suivi · Sans cookie',
    reverifyAria: 'Relancer la vérification humaine',
    toastRequired: 'Veuillez compléter la vérification humaine avant de soumettre.',
    toastExpired: 'La vérification a expiré. Veuillez recommencer.',
    toastReplayed: 'Le jeton de vérification a déjà été utilisé. Veuillez recommencer.',
    toastInvalid: 'La vérification humaine a échoué. Veuillez réessayer.',
    toastNetwork: 'Service de vérification indisponible. Veuillez réessayer.',
  },
  de: {
    idle: 'Menschliche Prüfung starten',
    solving: 'Wird geprüft',
    verified: 'Als Mensch bestätigt',
    expired: 'Prüfung abgelaufen, zum Wiederholen klicken',
    failed: 'Prüfung fehlgeschlagen, zum Wiederholen klicken',
    privacyTip: 'Datenschutzfreundliche Prüfung · Kein Tracking · Keine Cookies',
    reverifyAria: 'Menschliche Prüfung erneut ausführen',
    toastRequired: 'Bitte schließen Sie zuerst die menschliche Prüfung ab.',
    toastExpired: 'Die Prüfung ist abgelaufen. Bitte erneut bestätigen.',
    toastReplayed: 'Der Prüftoken wurde bereits verwendet. Bitte erneut bestätigen.',
    toastInvalid: 'Menschliche Prüfung fehlgeschlagen. Bitte erneut versuchen.',
    toastNetwork: 'Prüfdienst derzeit nicht erreichbar. Bitte erneut versuchen.',
  },
  es: {
    idle: 'Verificar que eres humano',
    solving: 'Verificando',
    verified: 'Verificación completada',
    expired: 'Verificación caducada, haz clic para reintentar',
    failed: 'Error de verificación, haz clic para reintentar',
    privacyTip: 'Verificación humana privada · Sin rastreo · Sin cookies',
    reverifyAria: 'Volver a realizar la verificación humana',
    toastRequired: 'Completa primero la verificación humana antes de enviar.',
    toastExpired: 'La verificación ha caducado. Vuelve a verificar.',
    toastReplayed: 'El token de verificación ya fue usado. Vuelve a verificar.',
    toastInvalid: 'La verificación humana falló. Inténtalo de nuevo.',
    toastNetwork: 'No se pudo conectar con el servicio de verificación.',
  },
  pt: {
    idle: 'Verificar que você é humano',
    solving: 'Verificando',
    verified: 'Verificação concluída',
    expired: 'Verificação expirada, clique para tentar novamente',
    failed: 'Falha na verificação, clique para tentar novamente',
    privacyTip: 'Verificação humana privada · Sem rastreamento · Sem cookies',
    reverifyAria: 'Executar verificação humana novamente',
    toastRequired: 'Conclua a verificação humana antes de enviar.',
    toastExpired: 'A verificação expirou. Verifique novamente.',
    toastReplayed: 'O token de verificação já foi usado. Verifique novamente.',
    toastInvalid: 'A verificação humana falhou. Tente novamente.',
    toastNetwork: 'Não foi possível conectar ao serviço de verificação.',
  },
}

export function getPowUiCopy(lang: Language): PowUiCopy {
  return COPY[lang] || COPY.en
}

export function isPowErrorCode(code: string | undefined | null): boolean {
  return code === 'pow_required' || code === 'pow_invalid' || code === 'pow_expired' || code === 'pow_replayed'
}

export function translatePowError(lang: Language, code: string): string {
  const c = getPowUiCopy(lang)
  switch (code) {
    case 'pow_required':
      return c.toastRequired
    case 'pow_expired':
      return c.toastExpired
    case 'pow_replayed':
      return c.toastReplayed
    case 'pow_invalid':
      return c.toastInvalid
    default:
      return c.toastNetwork
  }
}
