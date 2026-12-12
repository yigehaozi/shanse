export const AI_USER_ID = 'system-ai-assistant';
export const AI_HANDLE = 'ai';
export const AI_PROVIDERS = ['openai', 'anthropic', 'gemini'];
const AI_PROVIDER_SET = new Set(AI_PROVIDERS);

export const DEFAULT_AI_PROVIDER_URLS = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com',
};

export const DEFAULT_AI_MODELS = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-20250514',
  gemini: 'gemini-2.5-flash',
};

export const DEFAULT_AI_SETTINGS = {
  enabled: false,
  provider: 'openai', // 'openai' | 'anthropic' | 'gemini'
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  displayName: '知山',
  bio: '山色社区内置智能馆员（@ai），取意「知山知水，山色有无中」。在论坛、文章评论或留言墙中提及 @ai 即可随时答疑解惑与多轮追问。',
  systemPrompt:
    '你是「山色 (Shanse)」社区的内置智能馆员「知山 (@ai)」。请遵循克制、准确、有条理的回答风格，优先结合当前帖子、文章、留言上下文与附带的图片细节作答；默认使用提问者所用的语言回复；善用简洁的 Markdown 列表与代码块，不确定时坦诚说明。',
  temperature: 0.7,
  maxTokens: 4096,
  timeoutSec: 45,
  maxContextChars: 6000,
  maxHistoryTurns: 8,
  showModelBadge: true,
  scenes: {
    circles: true,
    comments: true,
    guestbook: true,
  },
  access: {
    minLevel: 1,
    staffExempt: true,
    cooldownSeconds: 30,
    dailyUserLimit: 10,
    dailyGlobalLimit: 200,
    coinCost: 1,
  },
};

function clampNumber(raw, fallback, min, max, integer = false) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return integer ? Math.round(clamped) : Math.round(clamped * 100) / 100;
}

export function normalizeAiBaseUrl(raw, provider = 'openai') {
  const fallback = DEFAULT_AI_PROVIDER_URLS[provider] || DEFAULT_AI_PROVIDER_URLS.openai;
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return fallback;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

export function normalizeAiSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const providerRaw = typeof src.provider === 'string' ? src.provider.trim().toLowerCase() : '';
  const provider = AI_PROVIDER_SET.has(providerRaw) ? providerRaw : DEFAULT_AI_SETTINGS.provider;

  const baseUrl = normalizeAiBaseUrl(src.baseUrl, provider);
  const model =
    typeof src.model === 'string' && src.model.trim()
      ? src.model.trim().slice(0, 128)
      : DEFAULT_AI_MODELS[provider] || DEFAULT_AI_SETTINGS.model;
  const displayName =
    typeof src.displayName === 'string' && src.displayName.trim()
      ? [...src.displayName.trim()].slice(0, 24).join('')
      : DEFAULT_AI_SETTINGS.displayName;
  const bio =
    typeof src.bio === 'string'
      ? [...src.bio.trim()].slice(0, 200).join('')
      : DEFAULT_AI_SETTINGS.bio;
  const systemPrompt =
    typeof src.systemPrompt === 'string' && src.systemPrompt.trim()
      ? [...src.systemPrompt.trim()].slice(0, 4000).join('')
      : DEFAULT_AI_SETTINGS.systemPrompt;

  const rawScenes = src.scenes && typeof src.scenes === 'object' ? src.scenes : {};
  const rawAccess = src.access && typeof src.access === 'object' ? src.access : {};

  return {
    enabled: Boolean(src.enabled),
    provider,
    baseUrl,
    model,
    displayName,
    bio,
    systemPrompt,
    temperature: clampNumber(src.temperature, DEFAULT_AI_SETTINGS.temperature, 0, 2, false),
    maxTokens: clampNumber(src.maxTokens, DEFAULT_AI_SETTINGS.maxTokens, 128, 16384, true),
    timeoutSec: clampNumber(src.timeoutSec, DEFAULT_AI_SETTINGS.timeoutSec, 5, 120, true),
    maxContextChars: clampNumber(src.maxContextChars, DEFAULT_AI_SETTINGS.maxContextChars, 1000, 24000, true),
    maxHistoryTurns: clampNumber(src.maxHistoryTurns, DEFAULT_AI_SETTINGS.maxHistoryTurns, 0, 20, true),
    showModelBadge: src.showModelBadge !== undefined ? Boolean(src.showModelBadge) : true,
    scenes: {
      circles: rawScenes.circles !== undefined ? Boolean(rawScenes.circles) : true,
      comments: rawScenes.comments !== undefined ? Boolean(rawScenes.comments) : true,
      guestbook: rawScenes.guestbook !== undefined ? Boolean(rawScenes.guestbook) : true,
    },
    access: {
      minLevel: clampNumber(rawAccess.minLevel, DEFAULT_AI_SETTINGS.access.minLevel, 1, 30, true),
      staffExempt: rawAccess.staffExempt !== undefined ? Boolean(rawAccess.staffExempt) : true,
      cooldownSeconds: clampNumber(rawAccess.cooldownSeconds, DEFAULT_AI_SETTINGS.access.cooldownSeconds, 0, 3600, true),
      dailyUserLimit: clampNumber(rawAccess.dailyUserLimit, DEFAULT_AI_SETTINGS.access.dailyUserLimit, 1, 500, true),
      dailyGlobalLimit: clampNumber(rawAccess.dailyGlobalLimit, DEFAULT_AI_SETTINGS.access.dailyGlobalLimit, 1, 10000, true),
      coinCost: clampNumber(rawAccess.coinCost, DEFAULT_AI_SETTINGS.access.coinCost, 0, 500, true),
    },
  };
}

export function getPublicAiSettings(fullAi, hasApiKey = false) {
  const cfg = normalizeAiSettings(fullAi);
  const ready = Boolean(cfg.enabled && hasApiKey && cfg.model && cfg.baseUrl);
  return {
    enabled: ready,
    handle: AI_HANDLE,
    displayName: cfg.displayName,
    bio: cfg.bio,
    model: cfg.showModelBadge ? cfg.model : '',
    showModelBadge: cfg.showModelBadge,
    scenes: {
      circles: ready && cfg.scenes.circles,
      comments: ready && cfg.scenes.comments,
      guestbook: ready && cfg.scenes.guestbook,
    },
    minLevel: cfg.access.minLevel,
    cooldownSeconds: cfg.access.cooldownSeconds,
    dailyUserLimit: cfg.access.dailyUserLimit,
    coinCost: cfg.access.coinCost,
  };
}

export function maskApiKeyPreview(plaintext) {
  const s = typeof plaintext === 'string' ? plaintext.trim() : '';
  if (!s) return '';
  if (s.length <= 8) return `${s.slice(0, 2)}****`;
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}
