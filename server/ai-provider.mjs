import { DEFAULT_AI_PROVIDER_URLS, normalizeAiBaseUrl } from './ai-config.mjs';

const MAX_RESPONSE_BYTES = 512 * 1024;

export class AiProviderError extends Error {
  constructor(code, message, status = 0, meta = null) {
    super(message || code);
    this.name = 'AiProviderError';
    this.code = code;
    this.httpStatus = status;
    this.meta = meta && typeof meta === 'object' ? meta : null;
  }
}

const MAX_QUIRK_ENTRIES = 200;
const endpointQuirks = new Map();

function getQuirk(key) {
  return endpointQuirks.get(key) || {};
}

function setQuirk(key, patch) {
  if (endpointQuirks.size >= MAX_QUIRK_ENTRIES && !endpointQuirks.has(key)) {
    const oldest = endpointQuirks.keys().next().value;
    if (oldest !== undefined) endpointQuirks.delete(oldest);
  }
  endpointQuirks.set(key, { ...getQuirk(key), ...patch });
}

export function resetAiProviderQuirks() {
  endpointQuirks.clear();
}

function looksLikeVisionInputError(message) {
  return /\b(?:image_url|image|vision|multimodal|media_type|inline_?data)\b/i.test(String(message || ''));
}

async function sendProviderRequest({ endpoint, headers, payload, timeoutMs, apiKey, fetchImpl }) {
  const startedAt = Date.now();
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(3000, Math.min(120000, Number(timeoutMs) || 45000))),
    });
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AiProviderError('ai_timeout', `Request timed out after ${Math.round(timeoutMs / 1000)}s`, 0, {
        latencyMs,
      });
    }
    throw new AiProviderError('ai_bad_gateway', sanitizeErrorText(err?.message || 'Network error', apiKey), 0, {
      latencyMs,
    });
  }

  const rawBody = await readLimitedText(response);
  const latencyMs = Math.max(1, Date.now() - startedAt);

  if (!response.ok) {
    let errMsg = rawBody;
    try {
      const parsedErr = JSON.parse(rawBody);
      errMsg = parsedErr?.error?.message || parsedErr?.message || parsedErr?.msg || rawBody;
    } catch {
      /* keep rawBody */
    }
    const err = classifyHttpError(response.status, errMsg, apiKey);
    err.meta = { latencyMs };
    throw err;
  }

  let data;
  try {
    data = JSON.parse(rawBody);
  } catch {
    throw new AiProviderError('ai_bad_gateway', 'Upstream returned invalid JSON', response.status, { latencyMs });
  }

  return { data, status: response.status, latencyMs };
}

/**
 * Attempts SSE streaming against OpenAI / Anthropic / Gemini endpoints when `onDelta` is supplied.
 * If upstream returns regular JSON instead of `text/event-stream`, gracefully returns `{ fallbackData }`
 * so callers and existing mocks never break.
 */
async function tryStreamingProviderRequest({
  provider,
  endpoint,
  headers,
  payload,
  timeoutMs,
  apiKey,
  modelName,
  onDelta,
  fetchImpl,
}) {
  const startedAt = Date.now();
  let streamEndpoint = endpoint;
  let streamPayload = payload;
  if (provider === 'openai') {
    streamPayload = { ...payload, stream: true };
  } else if (provider === 'anthropic') {
    streamPayload = { ...payload, stream: true };
  } else if (provider === 'gemini') {
    streamEndpoint = endpoint.replace(/:generateContent(\?|$)/, ':streamGenerateContent?alt=sse&').replace(/[?&]$/, '');
  }

  let response;
  try {
    response = await fetchImpl(streamEndpoint, {
      method: 'POST',
      headers: { ...headers, Accept: 'text/event-stream, application/json' },
      body: JSON.stringify(streamPayload),
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(3000, Math.min(120000, Number(timeoutMs) || 45000))),
    });
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AiProviderError('ai_timeout', `Request timed out after ${Math.round(timeoutMs / 1000)}s`, 0, {
        latencyMs,
      });
    }
    throw new AiProviderError('ai_bad_gateway', sanitizeErrorText(err?.message || 'Network error', apiKey), 0, {
      latencyMs,
    });
  }

  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (!response.ok) {
    const rawBody = await readLimitedText(response);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    let errMsg = rawBody;
    try {
      const parsedErr = JSON.parse(rawBody);
      errMsg = parsedErr?.error?.message || parsedErr?.message || parsedErr?.msg || rawBody;
    } catch {
      /* keep rawBody */
    }
    const err = classifyHttpError(response.status, errMsg, apiKey);
    err.meta = { latencyMs };
    throw err;
  }

  // Non-SSE response (standard JSON or test mock): parse normally without failing
  if (!contentType.includes('text/event-stream') || !response.body?.getReader) {
    const rawBody = await readLimitedText(response);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    let data;
    try {
      data = JSON.parse(rawBody);
    } catch {
      throw new AiProviderError('ai_bad_gateway', 'Upstream returned invalid JSON', response.status, { latencyMs });
    }
    return { streamed: false, data, status: response.status, latencyMs };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let resolvedModel = modelName;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_RESPONSE_BYTES * 2) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    let nlIdx;
    while ((nlIdx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      let chunk;
      try {
        chunk = JSON.parse(dataStr);
      } catch {
        continue;
      }
      let piece = '';
      if (provider === 'anthropic') {
        if (chunk?.message?.model) resolvedModel = String(chunk.message.model);
        if (chunk?.message?.usage?.input_tokens) promptTokens = Number(chunk.message.usage.input_tokens) || promptTokens;
        if (chunk?.usage?.output_tokens) completionTokens = Number(chunk.usage.output_tokens) || completionTokens;
        if (chunk?.type === 'content_block_delta' && chunk?.delta?.type === 'text_delta') {
          piece = String(chunk.delta.text || '');
        }
      } else if (provider === 'gemini') {
        if (chunk?.modelVersion) resolvedModel = String(chunk.modelVersion);
        if (chunk?.usageMetadata?.promptTokenCount) promptTokens = Number(chunk.usageMetadata.promptTokenCount) || promptTokens;
        if (chunk?.usageMetadata?.candidatesTokenCount) completionTokens = Number(chunk.usageMetadata.candidatesTokenCount) || completionTokens;
        const parts = chunk?.candidates?.[0]?.content?.parts;
        if (Array.isArray(parts)) {
          piece = parts
            .filter((p) => p && typeof p.text === 'string' && !p.thought)
            .map((p) => p.text)
            .join('');
        }
      } else {
        if (chunk?.model) resolvedModel = String(chunk.model);
        if (chunk?.usage?.prompt_tokens) promptTokens = Number(chunk.usage.prompt_tokens) || promptTokens;
        if (chunk?.usage?.completion_tokens) completionTokens = Number(chunk.usage.completion_tokens) || completionTokens;
        const delta = chunk?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string') piece = delta;
      }
      if (piece) {
        accumulated += piece;
        try {
          onDelta(piece, accumulated);
        } catch {
          /* ignore callback error */
        }
      }
    }
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  return {
    streamed: true,
    content: accumulated.trim(),
    model: resolvedModel,
    promptTokens,
    completionTokens,
    latencyMs,
    status: response.status,
  };
}

function sanitizeErrorText(raw, apiKey = '') {
  let out = String(raw || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (apiKey && apiKey.length >= 6) {
    out = out.split(apiKey).join('[REDACTED]');
  }
  return out.slice(0, 260);
}

async function readLimitedText(response, maxBytes = MAX_RESPONSE_BYTES) {
  const reader = response.body?.getReader?.();
  if (!reader) {
    const txt = await response.text();
    if (Buffer.byteLength(txt, 'utf8') > maxBytes) {
      throw new AiProviderError('ai_response_too_large', 'Upstream response exceeded 512KB limit');
    }
    return txt;
  }
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      throw new AiProviderError('ai_response_too_large', 'Upstream response exceeded 512KB limit');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function normalizeImages(rawImages) {
  if (!Array.isArray(rawImages) || rawImages.length === 0) return [];
  const out = [];
  for (const img of rawImages) {
    if (!img || typeof img !== 'object') continue;
    const mimeType = typeof img.mimeType === 'string' ? img.mimeType.trim().toLowerCase() : '';
    const base64 = typeof img.base64 === 'string' ? img.base64.trim() : '';
    if (!/^image\/(?:png|jpeg|webp|gif)$/.test(mimeType) || !base64) continue;
    out.push({ mimeType, base64 });
    if (out.length >= 4) break;
  }
  return out;
}

function normalizeMessages(messages) {
  const out = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    const role = m?.role === 'assistant' ? 'assistant' : 'user';
    const content = String(m?.content || '').trim();
    const images = role === 'user' ? normalizeImages(m?.images) : [];
    if (!content && images.length === 0) continue;
    // Merge adjacent identical roles for Anthropic / Gemini strict alternation compliance
    if (out.length > 0 && out[out.length - 1].role === role) {
      if (content) {
        out[out.length - 1].content = out[out.length - 1].content
          ? `${out[out.length - 1].content}\n\n${content}`
          : content;
      }
      if (images.length > 0) {
        const merged = [...out[out.length - 1].images, ...images].slice(0, 4);
        out[out.length - 1].images = merged;
      }
    } else {
      out.push({ role, content: content || '(image)', images });
    }
  }
  if (out.length > 0 && out[0].role !== 'user') {
    out.unshift({ role: 'user', content: '(context)', images: [] });
  }
  return out;
}

function resolveOpenAiEndpoint(baseUrl) {
  const clean = normalizeAiBaseUrl(baseUrl, 'openai');
  if (/\/chat\/completions$/i.test(clean)) return clean;
  return `${clean}/chat/completions`;
}

function resolveAnthropicEndpoint(baseUrl) {
  let clean = normalizeAiBaseUrl(baseUrl, 'anthropic');
  if (/\/messages$/i.test(clean)) return clean;
  clean = clean.replace(/\/v1$/i, '');
  return `${clean}/v1/messages`;
}

function resolveGeminiEndpoint(baseUrl, model) {
  let clean = normalizeAiBaseUrl(baseUrl, 'gemini');
  clean = clean.replace(/\/v1beta$/i, '');
  return `${clean}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}

function classifyHttpError(status, bodyText, apiKey) {
  const safe = sanitizeErrorText(bodyText, apiKey);
  if (status === 401 || status === 403) {
    return new AiProviderError('ai_auth_failed', safe || `HTTP ${status}`, status);
  }
  if (status === 429) {
    return new AiProviderError('ai_rate_limited', safe || 'HTTP 429', status);
  }
  if (status === 400 || status === 404 || status === 422) {
    return new AiProviderError('ai_bad_request', safe || `HTTP ${status}`, status);
  }
  return new AiProviderError('ai_bad_gateway', safe || `HTTP ${status}`, status);
}

function extractOpenAiContent(data) {
  const msg = data?.choices?.[0]?.message;
  if (!msg) return '';
  if (typeof msg.content === 'string') return msg.content.trim();
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function extractAnthropicContent(data) {
  const blocks = Array.isArray(data?.content) ? data.content : [];
  return blocks
    .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

function extractGeminiContent(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => p && typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
}

/**
 * Unified zero-dependency LLM invocation adapter supporting OpenAI-compatible,
 * native Anthropic Messages, and native Google Gemini REST APIs.
 */
export async function callAiProvider({
  provider = 'openai',
  baseUrl,
  apiKey,
  model,
  systemPrompt = '',
  messages = [],
  temperature = 0.7,
  maxTokens = 2048,
  timeoutMs = 45000,
  onDelta = null,
  fetchImpl = globalThis.fetch,
}) {
  const key = String(apiKey || '').trim();
  const modelName = String(model || '').trim();
  if (!key) throw new AiProviderError('ai_not_configured', 'API key is not configured');
  if (!modelName) throw new AiProviderError('ai_not_configured', 'Model name is not configured');

  const normMsgs = normalizeMessages(messages);
  if (normMsgs.length === 0) {
    throw new AiProviderError('ai_bad_request', 'Messages list cannot be empty');
  }

  let endpoint = '';
  let headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  let payload = {};

  if (provider === 'anthropic') {
    endpoint = resolveAnthropicEndpoint(baseUrl || DEFAULT_AI_PROVIDER_URLS.anthropic);
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
    payload = {
      model: modelName,
      max_tokens: maxTokens,
      temperature,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: normMsgs.map((m) =>
        m.images.length > 0
          ? {
              role: m.role,
              content: [
                ...m.images.map((img) => ({
                  type: 'image',
                  source: { type: 'base64', media_type: img.mimeType, data: img.base64 },
                })),
                { type: 'text', text: m.content },
              ],
            }
          : { role: m.role, content: m.content },
      ),
    };
  } else if (provider === 'gemini') {
    endpoint = resolveGeminiEndpoint(baseUrl || DEFAULT_AI_PROVIDER_URLS.gemini, modelName);
    headers['x-goog-api-key'] = key;
    payload = {
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
      contents: normMsgs.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [
          { text: m.content },
          ...m.images.map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.base64 } })),
        ],
      })),
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
      },
    };
  } else {
    endpoint = resolveOpenAiEndpoint(baseUrl || DEFAULT_AI_PROVIDER_URLS.openai);
    headers.Authorization = `Bearer ${key}`;
    payload = {
      model: modelName,
      temperature,
      max_tokens: maxTokens,
      stream: false,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...normMsgs.map((m) =>
          m.images.length > 0
            ? {
                role: m.role,
                content: [
                  { type: 'text', text: m.content },
                  ...m.images.map((img) => ({
                    type: 'image_url',
                    image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
                  })),
                ],
              }
            : { role: m.role, content: m.content },
        ),
      ],
    };
  }

  const hasImages = normMsgs.some((m) => m.images.length > 0);
  const quirkKey = `${provider}|${endpoint}|${modelName}`;
  const quirk = getQuirk(quirkKey);
  const totalBudgetMs = Math.max(3000, Math.min(120000, Number(timeoutMs) || 45000));
  const startedOverall = Date.now();
  const remainingTimeoutMs = () => Math.max(5000, totalBudgetMs - (Date.now() - startedOverall));

  let totalLatencyMs = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  if (typeof onDelta === 'function' && (provider === 'anthropic' || provider === 'gemini')) {
    try {
      const streamRes = await tryStreamingProviderRequest({
        provider,
        endpoint,
        headers,
        payload,
        timeoutMs: totalBudgetMs,
        apiKey: key,
        modelName,
        onDelta,
        fetchImpl,
      });
      if (streamRes.streamed && streamRes.content) {
        return {
          content: streamRes.content,
          model: streamRes.model || modelName,
          promptTokens: streamRes.promptTokens,
          completionTokens: streamRes.completionTokens,
          latencyMs: streamRes.latencyMs,
        };
      }
      if (!streamRes.streamed && streamRes.data) {
        const directContent =
          provider === 'anthropic'
            ? extractAnthropicContent(streamRes.data)
            : extractGeminiContent(streamRes.data);
        if (directContent) {
          try {
            onDelta(directContent, directContent);
          } catch {
            /* ignore */
          }
          return {
            content: directContent,
            model:
              (typeof streamRes.data?.model === 'string' && streamRes.data.model.trim()) ||
              (typeof streamRes.data?.modelVersion === 'string' && streamRes.data.modelVersion.trim()) ||
              modelName,
            promptTokens:
              Number(
                streamRes.data?.usage?.input_tokens ??
                  streamRes.data?.usageMetadata?.promptTokenCount ??
                  0,
              ) || 0,
            completionTokens:
              Number(
                streamRes.data?.usage?.output_tokens ??
                  streamRes.data?.usageMetadata?.candidatesTokenCount ??
                  0,
              ) || 0,
            latencyMs: streamRes.latencyMs,
          };
        }
      }
    } catch (streamErr) {
      if (
        !(streamErr instanceof AiProviderError && streamErr.code === 'ai_bad_request') ||
        (hasImages && looksLikeVisionInputError(streamErr.message))
      ) {
        throw streamErr;
      }
    }
  }

  if (provider === 'anthropic') {
    const res = await sendProviderRequest({
      endpoint,
      headers,
      payload,
      timeoutMs: totalBudgetMs,
      apiKey: key,
      fetchImpl,
    });
    const content = extractAnthropicContent(res.data);
    const promptTokens = Number(res.data?.usage?.input_tokens || 0) || 0;
    const completionTokens = Number(res.data?.usage?.output_tokens || 0) || 0;
    const resolvedModel =
      typeof res.data?.model === 'string' && res.data.model.trim() ? res.data.model.trim() : modelName;
    if (!content) {
      throw new AiProviderError('ai_empty_response', 'Model returned an empty response', res.status, {
        latencyMs: res.latencyMs,
        promptTokens,
        completionTokens,
      });
    }
    return {
      content,
      model: resolvedModel,
      promptTokens,
      completionTokens,
      latencyMs: res.latencyMs,
    };
  }

  if (provider === 'gemini') {
    let firstPayload = payload;
    let usedThinkingOverride = false;
    if (quirk.preferDisableThinking) {
      usedThinkingOverride = true;
      firstPayload = {
        ...payload,
        generationConfig: { ...payload.generationConfig, thinkingConfig: { thinkingBudget: 0 } },
      };
    }

    let res;
    try {
      res = await sendProviderRequest({
        endpoint,
        headers,
        payload: firstPayload,
        timeoutMs: remainingTimeoutMs(),
        apiKey: key,
        fetchImpl,
      });
    } catch (err) {
      if (
        usedThinkingOverride &&
        err instanceof AiProviderError &&
        err.code === 'ai_bad_request' &&
        !(hasImages && looksLikeVisionInputError(err.message))
      ) {
        setQuirk(quirkKey, { preferDisableThinking: false });
        res = await sendProviderRequest({
          endpoint,
          headers,
          payload,
          timeoutMs: remainingTimeoutMs(),
          apiKey: key,
          fetchImpl,
        });
      } else {
        throw err;
      }
    }

    const extractGeminiMeta = (r) => {
      const cand = r.data?.candidates?.[0];
      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      return {
        content: extractGeminiContent(r.data),
        hasThought: parts.some((p) => Boolean(p?.thought)),
        finishReason: String(cand?.finishReason || ''),
        promptTokens: Number(r.data?.usageMetadata?.promptTokenCount || 0) || 0,
        completionTokens: Number(r.data?.usageMetadata?.candidatesTokenCount || 0) || 0,
        resolvedModel:
          typeof r.data?.modelVersion === 'string' && r.data.modelVersion.trim()
            ? r.data.modelVersion.trim()
            : modelName,
      };
    };

    let parsed = extractGeminiMeta(res);
    totalLatencyMs += res.latencyMs;
    totalPromptTokens += parsed.promptTokens;
    totalCompletionTokens += parsed.completionTokens;

    if (!parsed.content && (parsed.hasThought || parsed.finishReason === 'MAX_TOKENS')) {
      setQuirk(quirkKey, { preferDisableThinking: true });
      const boostedMax = Math.min(8192, Math.max(maxTokens * 2, 2048));
      const retryPayload = {
        ...payload,
        generationConfig: {
          ...payload.generationConfig,
          maxOutputTokens: boostedMax,
          thinkingConfig: { thinkingBudget: 0 },
        },
      };
      try {
        const retryRes = await sendProviderRequest({
          endpoint,
          headers,
          payload: retryPayload,
          timeoutMs: remainingTimeoutMs(),
          apiKey: key,
          fetchImpl,
        });
        parsed = extractGeminiMeta(retryRes);
        totalLatencyMs += retryRes.latencyMs;
        totalPromptTokens += parsed.promptTokens;
        totalCompletionTokens += parsed.completionTokens;
        res = retryRes;
      } catch {
        /* preserve original empty/truncated diagnosis below */
      }
    }

    if (!parsed.content) {
      throw new AiProviderError(
        parsed.hasThought ? 'ai_reasoning_truncated' : 'ai_empty_response',
        parsed.hasThought
          ? 'Model exhausted max_tokens on reasoning before producing answer'
          : 'Model returned an empty response',
        res.status,
        {
          latencyMs: totalLatencyMs,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
        },
      );
    }

    return {
      content: parsed.content,
      model: parsed.resolvedModel,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      latencyMs: totalLatencyMs,
    };
  }

  // OpenAI-compatible protocol:
  // 1) Proactively pass lightweight reasoning throttle (`reasoning_effort: 'low'` or cached `thinking: { type: 'disabled' }`)
  //    so reasoning-by-default models (e.g. GLM-5, DeepSeek-R, o-series) respond swiftly without burning max_tokens.
  // 2) If an upstream rejects the optional parameter (400/422 non-vision), strip it, cache the quirk, and retry seamlessly.
  // 3) If a model still consumes max_tokens inside reasoning_content with empty content, retry once with thinking disabled & boosted max_tokens.
  const basePayload = payload;
  let initialPayload = basePayload;
  let initialExtraKind = 'none';
  if (quirk.preferDisableThinking) {
    initialPayload = { ...basePayload, thinking: { type: 'disabled' } };
    initialExtraKind = 'thinking';
  } else if (!quirk.skipReasoningEffort) {
    initialPayload = { ...basePayload, reasoning_effort: 'low' };
    initialExtraKind = 'reasoning_effort';
  }

  const sendOpenAiAttempt = async (attemptPayload) => {
    if (typeof onDelta === 'function') {
      const sr = await tryStreamingProviderRequest({
        provider: 'openai',
        endpoint,
        headers,
        payload: attemptPayload,
        timeoutMs: remainingTimeoutMs(),
        apiKey: key,
        modelName,
        onDelta,
        fetchImpl,
      });
      if (sr.streamed) {
        return {
          streamed: true,
          content: sr.content,
          model: sr.model || modelName,
          promptTokens: sr.promptTokens,
          completionTokens: sr.completionTokens,
          latencyMs: sr.latencyMs,
          status: sr.status,
        };
      }
      return { streamed: false, data: sr.data, status: sr.status, latencyMs: sr.latencyMs };
    }
    const r = await sendProviderRequest({
      endpoint,
      headers,
      payload: attemptPayload,
      timeoutMs: remainingTimeoutMs(),
      apiKey: key,
      fetchImpl,
    });
    return { streamed: false, ...r };
  };

  let res;
  try {
    res = await sendOpenAiAttempt(initialPayload);
  } catch (err) {
    if (
      initialExtraKind !== 'none' &&
      err instanceof AiProviderError &&
      err.code === 'ai_bad_request' &&
      !(hasImages && looksLikeVisionInputError(err.message))
    ) {
      totalLatencyMs += Number(err.meta?.latencyMs || 0);
      if (initialExtraKind === 'reasoning_effort') {
        setQuirk(quirkKey, { skipReasoningEffort: true });
      } else if (initialExtraKind === 'thinking') {
        setQuirk(quirkKey, { preferDisableThinking: false });
      }
      res = await sendOpenAiAttempt(basePayload);
    } else {
      throw err;
    }
  }

  if (res.streamed && res.content) {
    return {
      content: res.content,
      model: res.model || modelName,
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
      latencyMs: totalLatencyMs + res.latencyMs,
    };
  }

  const extractOpenAiMeta = (r) => {
    const choice = r.data?.choices?.[0];
    const msg = choice?.message || {};
    const reasoningTokens = Number(r.data?.usage?.completion_tokens_details?.reasoning_tokens || 0) || 0;
    const hasReasoning = Boolean(
      reasoningTokens > 0 ||
        (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) ||
        (typeof msg.reasoning === 'string' && msg.reasoning.trim()),
    );
    return {
      content: extractOpenAiContent(r.data),
      finishReason: String(choice?.finish_reason || ''),
      hasReasoning,
      promptTokens: Number(r.data?.usage?.prompt_tokens || 0) || 0,
      completionTokens: Number(r.data?.usage?.completion_tokens || 0) || 0,
      resolvedModel:
        typeof r.data?.model === 'string' && r.data.model.trim() ? r.data.model.trim() : modelName,
    };
  };

  let parsed = extractOpenAiMeta(res);
  totalLatencyMs += res.latencyMs;
  totalPromptTokens += parsed.promptTokens;
  totalCompletionTokens += parsed.completionTokens;

  if (!parsed.content && (parsed.hasReasoning || parsed.finishReason === 'length')) {
    const boostedMax = Math.min(8192, Math.max(maxTokens * 2, 2048));
    let retryRes = null;
    try {
      retryRes = await sendProviderRequest({
        endpoint,
        headers,
        payload: { ...basePayload, max_tokens: boostedMax, thinking: { type: 'disabled' } },
        timeoutMs: remainingTimeoutMs(),
        apiKey: key,
        fetchImpl,
      });
      setQuirk(quirkKey, { preferDisableThinking: true });
    } catch (retryErr) {
      if (retryErr instanceof AiProviderError && retryErr.code === 'ai_bad_request') {
        totalLatencyMs += Number(retryErr.meta?.latencyMs || 0);
        try {
          retryRes = await sendProviderRequest({
            endpoint,
            headers,
            payload: { ...basePayload, max_tokens: boostedMax },
            timeoutMs: remainingTimeoutMs(),
            apiKey: key,
            fetchImpl,
          });
        } catch {
          retryRes = null;
        }
      }
    }
    if (retryRes) {
      const retryParsed = extractOpenAiMeta(retryRes);
      totalLatencyMs += retryRes.latencyMs;
      totalPromptTokens += retryParsed.promptTokens;
      totalCompletionTokens += retryParsed.completionTokens;
      res = retryRes;
      if (retryParsed.content) {
        parsed = retryParsed;
      } else {
        parsed = { ...retryParsed, hasReasoning: parsed.hasReasoning || retryParsed.hasReasoning };
      }
    }
  }

  if (!parsed.content) {
    throw new AiProviderError(
      parsed.hasReasoning ? 'ai_reasoning_truncated' : 'ai_empty_response',
      parsed.hasReasoning
        ? 'Model exhausted max_tokens on reasoning before producing answer'
        : 'Model returned an empty response',
      res.status,
      {
        latencyMs: totalLatencyMs,
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
      },
    );
  }

  return {
    content: parsed.content,
    model: parsed.resolvedModel,
    promptTokens: totalPromptTokens,
    completionTokens: totalCompletionTokens,
    latencyMs: totalLatencyMs,
  };
}

export async function testAiConnection({
  provider = 'openai',
  baseUrl,
  apiKey,
  model,
  timeoutMs = 25000,
  fetchImpl = globalThis.fetch,
}) {
  return callAiProvider({
    provider,
    baseUrl,
    apiKey,
    model,
    systemPrompt: 'Reply concisely with OK and a 1-sentence greeting.',
    messages: [{ role: 'user', content: 'Ping! Please confirm you are online.' }],
    temperature: 0.2,
    maxTokens: 256,
    timeoutMs,
    fetchImpl,
  });
}

function resolveModelsEndpoint(provider, baseUrl) {
  if (provider === 'anthropic') {
    const clean = normalizeAiBaseUrl(baseUrl || DEFAULT_AI_PROVIDER_URLS.anthropic, 'anthropic')
      .replace(/\/messages$/i, '')
      .replace(/\/v1$/i, '');
    return `${clean}/v1/models`;
  }
  if (provider === 'gemini') {
    const clean = normalizeAiBaseUrl(baseUrl || DEFAULT_AI_PROVIDER_URLS.gemini, 'gemini').replace(
      /\/v1beta$/i,
      '',
    );
    return `${clean}/v1beta/models?pageSize=100`;
  }
  const clean = normalizeAiBaseUrl(baseUrl || DEFAULT_AI_PROVIDER_URLS.openai, 'openai').replace(
    /\/chat\/completions$/i,
    '',
  );
  return `${clean}/models`;
}

/**
 * Dynamically discovers available model IDs from the configured upstream provider endpoint
 * (OpenAI-compatible /models, Anthropic /v1/models, Gemini /v1beta/models).
 */
export async function listAiModels({
  provider = 'openai',
  baseUrl,
  apiKey,
  timeoutMs = 15000,
  fetchImpl = globalThis.fetch,
}) {
  const key = String(apiKey || '').trim();
  if (!key) throw new AiProviderError('ai_not_configured', 'API key is not configured');

  const endpoint = resolveModelsEndpoint(provider, baseUrl);
  const headers = { Accept: 'application/json' };
  if (provider === 'anthropic') {
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
  } else if (provider === 'gemini') {
    headers['x-goog-api-key'] = key;
  } else {
    headers.Authorization = `Bearer ${key}`;
  }

  const startedAt = Date.now();
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(Math.max(3000, Math.min(30000, Number(timeoutMs) || 15000))),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AiProviderError('ai_timeout', 'Model discovery request timed out');
    }
    throw new AiProviderError('ai_bad_gateway', sanitizeErrorText(err?.message || 'Network error', key));
  }

  const rawBody = await readLimitedText(response, 1024 * 1024);
  const latencyMs = Math.max(1, Date.now() - startedAt);
  if (!response.ok) {
    let errMsg = rawBody;
    try {
      const parsedErr = JSON.parse(rawBody);
      errMsg = parsedErr?.error?.message || parsedErr?.message || parsedErr?.msg || rawBody;
    } catch {
      /* keep rawBody */
    }
    throw classifyHttpError(response.status, errMsg, key);
  }

  let data;
  try {
    data = JSON.parse(rawBody);
  } catch {
    throw new AiProviderError('ai_bad_gateway', 'Upstream returned invalid JSON for models list', response.status);
  }

  const seen = new Map();
  if (provider === 'gemini') {
    const list = Array.isArray(data?.models) ? data.models : [];
    for (const item of list) {
      const methods = Array.isArray(item?.supportedGenerationMethods) ? item.supportedGenerationMethods : null;
      if (methods && !methods.includes('generateContent')) continue;
      const id = String(item?.name || '').replace(/^models\//, '').trim();
      if (!id || seen.has(id)) continue;
      seen.set(id, { id, label: typeof item?.displayName === 'string' ? item.displayName.trim() : '' });
    }
  } else {
    const list = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.models)
        ? data.models
        : Array.isArray(data)
          ? data
          : [];
    for (const item of list) {
      const id = typeof item === 'string' ? item.trim() : String(item?.id || item?.name || '').trim();
      if (!id || seen.has(id)) continue;
      const label =
        typeof item?.display_name === 'string'
          ? item.display_name.trim()
          : typeof item?.owned_by === 'string'
            ? item.owned_by.trim()
            : '';
      seen.set(id, { id, label });
    }
  }

  const models = Array.from(seen.values())
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, 200);

  return { models, latencyMs };
}
