import type { Language } from './languages'

export interface RealtimeAiCopy {
  newRepliesBanner: (count: number) => string
  loadNewReplies: string
  aiStreamingLive: string
  aiSummaryTitle: string
  aiSummaryBtn: string
  aiSummaryGenerating: string
  aiSummaryRefresh: string
  aiSummaryCachedAt: (replyCount: number) => string
  aiSummaryEmpty: string
  aiSummaryFailed: string
  aiSummaryMinReplies: (min: number) => string
}

const REALTIME_AI_I18N: Record<Language, RealtimeAiCopy> = {
  zh: {
    newRepliesBanner: (n) => `本帖新增 ${n} 条回复`,
    loadNewReplies: '点击加载',
    aiStreamingLive: '正在实时流式生成…',
    aiSummaryTitle: 'AI 讨论总结',
    aiSummaryBtn: '生成本帖总结',
    aiSummaryGenerating: '正在提炼观点…',
    aiSummaryRefresh: '更新总结',
    aiSummaryCachedAt: (n) => `基于 ${n} 条回复提炼`,
    aiSummaryEmpty: '点击按钮，由 AI 自动梳理本帖核心观点与共识。',
    aiSummaryFailed: '暂时无法生成讨论总结，请稍后重试。',
    aiSummaryMinReplies: (min) => `满 ${min} 条回复后开放 AI 总结`,
  },
  'zh-TW': {
    newRepliesBanner: (n) => `本帖新增 ${n} 則回覆`,
    loadNewReplies: '點擊載入',
    aiStreamingLive: '正在即時串流生成…',
    aiSummaryTitle: 'AI 討論總結',
    aiSummaryBtn: '產生本帖總結',
    aiSummaryGenerating: '正在整理觀點…',
    aiSummaryRefresh: '更新總結',
    aiSummaryCachedAt: (n) => `依據 ${n} 則回覆整理`,
    aiSummaryEmpty: '點擊按鈕，由 AI 自動歸納本帖核心觀點與共識。',
    aiSummaryFailed: '暫時無法產生討論總結，請稍後重試。',
    aiSummaryMinReplies: (min) => `滿 ${min} 則回覆後開放 AI 總結`,
  },
  en: {
    newRepliesBanner: (n) => (n === 1 ? '1 new reply posted' : `${n} new replies posted`),
    loadNewReplies: 'Load now',
    aiStreamingLive: 'Streaming live response…',
    aiSummaryTitle: 'AI Thread Summary',
    aiSummaryBtn: 'Summarize Thread',
    aiSummaryGenerating: 'Summarizing…',
    aiSummaryRefresh: 'Refresh',
    aiSummaryCachedAt: (n) => `Synthesized from ${n} replies`,
    aiSummaryEmpty: 'Generate a concise TL;DR of key arguments and consensus.',
    aiSummaryFailed: 'Unable to generate thread summary right now.',
    aiSummaryMinReplies: (min) => `Available once thread reaches ${min} replies`,
  },
  ja: {
    newRepliesBanner: (n) => `新着返信が ${n} 件あります`,
    loadNewReplies: '読み込む',
    aiStreamingLive: 'リアルタイム生成中…',
    aiSummaryTitle: 'AI スレッド要約',
    aiSummaryBtn: '議論を要約',
    aiSummaryGenerating: '要約を生成中…',
    aiSummaryRefresh: '要約を更新',
    aiSummaryCachedAt: (n) => `${n} 件の返信から要約`,
    aiSummaryEmpty: 'AI が主要な論点と合意事項を簡潔にまとめます。',
    aiSummaryFailed: '要約を生成できませんでした。後ほどお試しください。',
    aiSummaryMinReplies: (min) => `返信 ${min} 件以上で要約が利用可能`,
  },
  ko: {
    newRepliesBanner: (n) => `새 답글 ${n}개가 등록되었습니다`,
    loadNewReplies: '불러오기',
    aiStreamingLive: '실시간 스트리밍 생성 중…',
    aiSummaryTitle: 'AI 토론 요약',
    aiSummaryBtn: '스레드 요약',
    aiSummaryGenerating: '요약 생성 중…',
    aiSummaryRefresh: '요약 새로고침',
    aiSummaryCachedAt: (n) => `답글 ${n}개 기준 요약`,
    aiSummaryEmpty: 'AI가 핵심 논점과 결론을 간결하게 정리합니다.',
    aiSummaryFailed: '토론 요약을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    aiSummaryMinReplies: (min) => `답글 ${min}개 이상일 때 요약 가능`,
  },
  ru: {
    newRepliesBanner: (n) => `Новых ответов: ${n}`,
    loadNewReplies: 'Загрузить',
    aiStreamingLive: 'Потоковая генерация ответа…',
    aiSummaryTitle: 'ИИ-резюме темы',
    aiSummaryBtn: 'Суммировать тему',
    aiSummaryGenerating: 'Формируем резюме…',
    aiSummaryRefresh: 'Обновить',
    aiSummaryCachedAt: (n) => `По ${n} ответам`,
    aiSummaryEmpty: 'Краткая сводка основных аргументов и выводов дискуссии.',
    aiSummaryFailed: 'Не удалось создать резюме. Попробуйте позже.',
    aiSummaryMinReplies: (min) => `Доступно при ${min}+ ответах`,
  },
  fr: {
    newRepliesBanner: (n) => (n === 1 ? '1 nouvelle réponse' : `${n} nouvelles réponses`),
    loadNewReplies: 'Charger',
    aiStreamingLive: 'Génération en flux continu…',
    aiSummaryTitle: 'Synthèse IA du sujet',
    aiSummaryBtn: 'Résumer le sujet',
    aiSummaryGenerating: 'Synthèse en cours…',
    aiSummaryRefresh: 'Actualiser',
    aiSummaryCachedAt: (n) => `Synthèse basée sur ${n} réponses`,
    aiSummaryEmpty: 'Générez un résumé clair des arguments et consensus clés.',
    aiSummaryFailed: 'Impossible de générer la synthèse pour le moment.',
    aiSummaryMinReplies: (min) => `Disponible dès ${min} réponses`,
  },
  de: {
    newRepliesBanner: (n) => (n === 1 ? '1 neue Antwort' : `${n} neue Antworten`),
    loadNewReplies: 'Jetzt laden',
    aiStreamingLive: 'Live-Streaming-Antwort…',
    aiSummaryTitle: 'KI-Zusammenfassung',
    aiSummaryBtn: 'Thema zusammenfassen',
    aiSummaryGenerating: 'Wird zusammengefasst…',
    aiSummaryRefresh: 'Aktualisieren',
    aiSummaryCachedAt: (n) => `Basierend auf ${n} Antworten`,
    aiSummaryEmpty: 'Erstelle eine prägnante Übersicht der wichtigsten Punkte.',
    aiSummaryFailed: 'Zusammenfassung konnte derzeit nicht erstellt werden.',
    aiSummaryMinReplies: (min) => `Verfügbar ab ${min} Antworten`,
  },
  es: {
    newRepliesBanner: (n) => (n === 1 ? '1 nueva respuesta' : `${n} nuevas respuestas`),
    loadNewReplies: 'Cargar ahora',
    aiStreamingLive: 'Generando en tiempo real…',
    aiSummaryTitle: 'Resumen IA del hilo',
    aiSummaryBtn: 'Resumir hilo',
    aiSummaryGenerating: 'Resumiendo…',
    aiSummaryRefresh: 'Actualizar',
    aiSummaryCachedAt: (n) => `Basado en ${n} respuestas`,
    aiSummaryEmpty: 'Genera un resumen conciso de los argumentos y conclusiones clave.',
    aiSummaryFailed: 'No se pudo generar el resumen en este momento.',
    aiSummaryMinReplies: (min) => `Disponible a partir de ${min} respuestas`,
  },
  pt: {
    newRepliesBanner: (n) => (n === 1 ? '1 nova resposta' : `${n} novas respostas`),
    loadNewReplies: 'Carregar agora',
    aiStreamingLive: 'Gerando em tempo real…',
    aiSummaryTitle: 'Resumo IA do tópico',
    aiSummaryBtn: 'Resumir tópico',
    aiSummaryGenerating: 'Resumindo…',
    aiSummaryRefresh: 'Atualizar',
    aiSummaryCachedAt: (n) => `Com base em ${n} respostas`,
    aiSummaryEmpty: 'Gere um resumo conciso dos principais argumentos e consensos.',
    aiSummaryFailed: 'Não foi possível gerar o resumo no momento.',
    aiSummaryMinReplies: (min) => `Disponível a partir de ${min} respostas`,
  },
}

export function getRealtimeAiCopy(lang: Language): RealtimeAiCopy {
  return REALTIME_AI_I18N[lang] || REALTIME_AI_I18N.en
}
