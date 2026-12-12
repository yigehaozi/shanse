import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSiteServer } from './app.mjs';
import { hashPassword } from './auth.mjs';
import { AI_USER_ID, DEFAULT_AI_SETTINGS } from './ai-config.mjs';
import { resetAiProviderQuirks } from './ai-provider.mjs';
import { hasAiMention, recoverStaleAiInvocations, waitForAiQueueIdle } from './ai-service.mjs';
import { renderReplyMarkdown } from './markdown.mjs';

/**
 * Local mock LLM upstream supporting OpenAI-compatible (including Zhipu-style /api/coding/paas/v4),
 * Anthropic Messages (/v1/messages), and Google Gemini (/v1beta/models/:model:generateContent).
 */
async function startMockLlm() {
  const requests = [];
  let mode = 'ok'; // 'ok' | 'fail500' | 'echo_at_ai'

  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    let json = null;
    try {
      json = JSON.parse(rawBody);
    } catch {
      /* ignore */
    }
    const record = {
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: json,
      rawBody,
    };
    requests.push(record);

    if (mode === 'fail500') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'Mock upstream overloaded' } }));
      return;
    }

    if (
      mode === 'reject_vision' &&
      Array.isArray(json?.messages) &&
      json.messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'))
    ) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'This model does not support image_url inputs' } }));
      return;
    }

    const replyText =
      mode === 'echo_at_ai'
        ? '好的，这里顺便提到 @ai 也不应递归触发二次回复。'
        : `Mock AI reply #${requests.length} for ${req.url}`;

    // Dynamic model discovery endpoints (OpenAI / Anthropic / Gemini)
    if (req.method === 'GET' && req.url.endsWith('/models')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [
            { id: 'glm-5', owned_by: 'zhipu' },
            { id: 'gpt-4o-mini', owned_by: 'openai' },
          ],
        }),
      );
      return;
    }
    if (req.method === 'GET' && req.url.startsWith('/v1beta/models')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          models: [
            { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/embedding-001', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
          ],
        }),
      );
      return;
    }

    // Anthropic Messages API
    if (req.url.endsWith('/v1/messages')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'msg_mock',
          model: json?.model || 'claude-mock',
          content: [{ type: 'text', text: replyText }],
          usage: { input_tokens: 42, output_tokens: 18 },
        }),
      );
      return;
    }

    // Google Gemini API
    if (req.url.includes(':generateContent')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text: replyText }],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 15 },
        }),
      );
      return;
    }

    // OpenAI-compatible (e.g. /v1/chat/completions or /api/coding/paas/v4/chat/completions)
    if (req.url.endsWith('/chat/completions')) {
      if (mode === 'reject_reasoning_effort' && json && Object.prototype.hasOwnProperty.call(json, 'reasoning_effort')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Unrecognized request argument supplied: reasoning_effort' } }));
        return;
      }
      if (mode === 'reasoning_empty_unless_disabled' && json?.thinking?.type !== 'disabled') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'chatcmpl_reasoning_trunc',
            model: json?.model || 'glm-5.3-flash',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: '', reasoning_content: 'Deep reasoning chain that ate max_tokens...' },
                finish_reason: 'length',
              },
            ],
            usage: {
              prompt_tokens: 120,
              completion_tokens: json?.max_tokens || 2048,
              completion_tokens_details: { reasoning_tokens: json?.max_tokens || 2048 },
            },
          }),
        );
        return;
      }
      if (mode === 'always_reasoning_empty') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            id: 'chatcmpl_always_empty',
            model: json?.model || 'glm-5.3-flash',
            choices: [
              {
                index: 0,
                message: { role: 'assistant', content: '', reasoning_content: 'Still thinking without final answer...' },
                finish_reason: 'length',
              },
            ],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 1024,
              completion_tokens_details: { reasoning_tokens: 1024 },
            },
          }),
        );
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'chatcmpl_mock',
          model: json?.model || 'gpt-mock',
          choices: [{ index: 0, message: { role: 'assistant', content: replyText }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 55, completion_tokens: 24 },
        }),
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'unexpected_path', url: req.url }));
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    setMode(next) {
      mode = next;
    },
    clearRequests() {
      requests.length = 0;
    },
    async close() {
      await new Promise((r) => server.close(r));
    },
  };
}

async function startHarness() {
  const dir = mkdtempSync(join(tmpdir(), 'wwwss-ai-test-'));
  const dbPath = join(dir, 'site.sqlite');
  const distDir = join(dir, 'dist');
  const uploadsDir = join(dir, 'uploads');
  mkdirSync(distDir, { recursive: true });
  mkdirSync(uploadsDir, { recursive: true });
  writeFileSync(join(distDir, 'index.html'), '<!doctype html><html><head><title>Shanse</title></head><body><div id="root"></div></body></html>');
  const passwordHash = await hashPassword('AiAdminPass2026!');

  const server = createSiteServer({
    dbPath,
    distDir,
    uploadsDir,
    passwordHash,
    encryptionSecret: 'unit-test-encryption-secret-32-bytes!!',
    cookieSecure: false,
    disableBackgroundJobs: true,
    siteUrl: 'https://example.com',
    allowedOrigins: ['https://example.com'],
    rateLimits: {
      login: [200, 60_000],
      register: [200, 60_000],
      submit: [200, 60_000],
      like: [200, 60_000],
      profile: [200, 60_000],
    },
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const db = server._internals.db;
  // Disable PoW captcha for deterministic API tests
  db.prepare("INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('powCaptcha', ?, ?)").run(
    JSON.stringify({ enabled: false }),
    new Date().toISOString(),
  );

  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', cookie = '', body } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        Origin: 'https://example.com',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* non-json */
    }
    const setCookies = res.headers.getSetCookie?.() || [];
    const nextCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, json, text, cookie: nextCookie };
  }

  async function loginAdmin() {
    const r = await req('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'AiAdminPass2026!' },
    });
    assert.equal(r.status, 200);
    return r.cookie;
  }

  async function registerMember(username, email) {
    const r = await req('/api/auth/register', {
      method: 'POST',
      body: {
        username,
        displayName: username,
        email,
        password: 'MemberPass2026!',
        acceptLegal: true,
      },
    });
    assert.equal(r.status, 201, `register ${username} failed: ${r.text}`);
    return { cookie: r.cookie, user: r.json.user };
  }

  return {
    server,
    db,
    uploadsDir,
    req,
    loginAdmin,
    registerMember,
    async cleanup() {
      await waitForAiQueueIdle(db, 10000);
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('hasAiMention ignores code blocks, inline code and email addresses while matching real @ai mentions', () => {
  assert.equal(hasAiMention('请问 @ai 这个架构怎么优化？'), true);
  assert.equal(hasAiMention('@AI 帮我总结一下'), true);
  assert.equal(hasAiMention('联系 test@ai.com 咨询'), false);
  assert.equal(hasAiMention('行内代码 `@ai` 不应触发'), false);
  assert.equal(hasAiMention('```js\n// @ai inside fence\n```'), false);
  assert.equal(hasAiMention('提到 @alice 不应触发'), false);
});

test('Admin AI config encryption, masking, access control, reserved handle and 3-protocol connectivity tests', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('alice_ai', 'alice_ai@example.com');

    // Non-admin cannot read or mutate AI config
    const forbidGet = await h.req('/api/admin/ai/config', { cookie: member.cookie });
    assert.equal(forbidGet.status, 401);

    // Reserved username 'ai' blocked on registration
    const reservedReg = await h.req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'ai',
        email: 'fake_ai@example.com',
        password: 'Password123!',
        acceptLegal: true,
      },
    });
    assert.equal(reservedReg.status, 400);
    assert.equal(reservedReg.json?.error, 'username_reserved');

    // System AI user cannot log in
    const aiLogin = await h.req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'ai', password: '!ai-bot-disabled!' },
    });
    assert.equal(aiLogin.status, 401);

    // Save OpenAI-compatible Zhipu Coding Plan style URL (must NOT force /v1)
    const testSecret = 'sk-secret-key-xyz-9876543210';
    const putOpenAi = await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/api/coding/paas/v4`,
        model: 'glm-4.7',
        apiKey: testSecret,
        scenes: { circles: true, comments: true, guestbook: true },
      },
    });
    assert.equal(putOpenAi.status, 200);
    assert.equal(putOpenAi.json.config.hasApiKey, true);
    assert.ok(!putOpenAi.text.includes(testSecret), 'Plaintext API key must never be echoed back');
    assert.equal(putOpenAi.json.config.apiKeyPreview, 'sk-s••••3210');

    // Verify encrypted at rest in SQLite
    const rawRow = h.db.prepare("SELECT value_json FROM site_settings WHERE key = 'secret:ai_api_key'").get();
    assert.ok(rawRow?.value_json, 'Encrypted API key row should exist');
    assert.ok(!rawRow.value_json.includes(testSecret), 'API key must be encrypted at rest');

    // 1) Test OpenAI-compatible (Zhipu /api/coding/paas/v4 -> /api/coding/paas/v4/chat/completions)
    const testOpenAi = await h.req('/api/admin/ai/test', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(testOpenAi.status, 200);
    assert.equal(testOpenAi.json.ok, true);
    assert.equal(mock.requests.at(-1).url, '/api/coding/paas/v4/chat/completions');
    assert.equal(mock.requests.at(-1).headers.authorization, `Bearer ${testSecret}`);

    // 2) Test Anthropic Messages protocol
    const testAnthropic = await h.req('/api/admin/ai/test', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        provider: 'anthropic',
        baseUrl: mock.baseUrl,
        model: 'claude-3-5-sonnet-latest',
      },
    });
    assert.equal(testAnthropic.status, 200);
    assert.equal(testAnthropic.json.ok, true);
    assert.equal(mock.requests.at(-1).url, '/v1/messages');
    assert.equal(mock.requests.at(-1).headers['x-api-key'], testSecret);
    assert.equal(mock.requests.at(-1).headers['anthropic-version'], '2023-06-01');

    // 3) Test Google Gemini protocol (key sent via x-goog-api-key header, NEVER in URL query)
    const testGemini = await h.req('/api/admin/ai/test', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        provider: 'gemini',
        baseUrl: mock.baseUrl,
        model: 'gemini-2.5-flash',
      },
    });
    assert.equal(testGemini.status, 200);
    assert.equal(testGemini.json.ok, true);
    assert.equal(mock.requests.at(-1).url, '/v1beta/models/gemini-2.5-flash:generateContent');
    assert.equal(mock.requests.at(-1).headers['x-goog-api-key'], testSecret);
    assert.ok(!mock.requests.at(-1).url.includes(testSecret), 'Gemini key must not appear in URL');

    // 4) Dynamic model discovery across OpenAI, Anthropic & Gemini
    const modelsOpenAi = await h.req('/api/admin/ai/models', {
      method: 'POST',
      cookie: adminCookie,
      body: {},
    });
    assert.equal(modelsOpenAi.status, 200);
    assert.equal(modelsOpenAi.json.ok, true);
    assert.ok(modelsOpenAi.json.models.some((m) => m.id === 'glm-5'));

    const modelsAnthropic = await h.req('/api/admin/ai/models', {
      method: 'POST',
      cookie: adminCookie,
      body: { provider: 'anthropic', baseUrl: mock.baseUrl },
    });
    assert.equal(modelsAnthropic.status, 200);
    assert.equal(modelsAnthropic.json.ok, true);
    assert.equal(mock.requests.at(-1).url, '/v1/models');

    const modelsGemini = await h.req('/api/admin/ai/models', {
      method: 'POST',
      cookie: adminCookie,
      body: { provider: 'gemini', baseUrl: mock.baseUrl },
    });
    assert.equal(modelsGemini.status, 200);
    assert.equal(modelsGemini.json.ok, true);
    assert.ok(modelsGemini.json.models.some((m) => m.id === 'gemini-2.5-flash'));
    assert.ok(!modelsGemini.json.models.some((m) => m.id === 'embedding-001'), 'Gemini discovery skips non-generateContent models');

    // Clear API key
    const cleared = await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: { clearApiKey: true },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.config.hasApiKey, false);
  } finally {
    await h.cleanup();
    await mock.close();
  }
});

test('Circles thread & nested multi-turn @ai excludes locked_content_md/PII and never recurses', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('bob_circle', 'bob_secret_email@example.com');

    // Configure & enable AI
    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/v1`,
        model: 'glm-4.7',
        apiKey: 'sk-circle-test-key',
        scenes: { circles: true, comments: true, guestbook: true },
        access: { minLevel: 1, cooldownSeconds: 0, dailyUserLimit: 20, dailyGlobalLimit: 100, coinCost: 0 },
      },
    });

    // Create a public circle as admin & join as member
    const createCircle = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'AI 实验室',
        slug: 'ai-lab',
        descriptionMd: '测试圈子',
        visibility: 'public',
        joinMode: 'open',
      },
    });
    assert.equal(createCircle.status, 201, createCircle.text);
    const circleSlug = createCircle.json?.circle?.slug || createCircle.json?.slug || 'ai-lab';
    await h.req(`/api/circles/${circleSlug}/join`, { method: 'POST', cookie: member.cookie });

    // Mention candidates include @ai first
    const cands = await h.req(`/api/circles/${circleSlug}/mention-candidates?q=a`, { cookie: member.cookie });
    assert.equal(cands.status, 200);
    const candList = cands.json.candidates || cands.json.items || [];
    assert.equal(candList[0]?.username, 'ai');
    assert.equal(candList[0]?.isAi, true);

    // Create a resource thread with paid locked_content_md + @ai mention
    const secretPayload = 'TOP_SECRET_PAID_PASSWORD_XYZ_999';
    mock.setMode('echo_at_ai');
    const createRes = await h.req(`/api/circles/${circleSlug}/threads`, {
      method: 'POST',
      cookie: member.cookie,
      body: {
        title: 'AI 资源帖上下文测试',
        kind: 'resource',
        contentMd: '这是一篇公开资源帖，请 @ai 帮我总结公开部分要点。',
        resource: { url: 'https://example.com/public-doc', category: 'design', pricing: 'free' },
        unlockPrice: 10,
        lockedContentMd: `这是付费隐藏区：${secretPayload}`,
      },
    });
    assert.equal(createRes.status, 201, createRes.text);
    assert.equal(createRes.json.aiTrigger?.status, 'queued');
    const threadId = createRes.json.thread.id;
    const invId1 = createRes.json.aiTrigger.invocationId;

    await waitForAiQueueIdle(h.db, 10000);

    // Verify invocation completed and only ONE LLM request was made (no recursion despite AI replying with "@ai")
    assert.equal(mock.requests.length, 1);
    const sentPrompt = JSON.stringify(mock.requests[0].body);
    assert.ok(!sentPrompt.includes(secretPayload), 'Paid locked_content_md must NEVER be sent to LLM');
    assert.ok(!sentPrompt.includes('bob_secret_email@example.com'), 'Member email must NEVER be sent to LLM');

    const statusRes = await h.req(`/api/ai/invocations/${invId1}`, { cookie: member.cookie });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.invocation.status, 'completed');

    // Verify AI reply landed in thread replies with isAi=true and aiModel
    const threadRes = await h.req(`/api/threads/${threadId}`, { cookie: member.cookie });
    assert.equal(threadRes.status, 200);
    const aiRootReply = threadRes.json.replies.find((r) => r.author?.isAi);
    assert.ok(aiRootReply, 'AI reply should exist on thread');
    assert.equal(aiRootReply.author.id, AI_USER_ID);
    assert.equal(aiRootReply.aiModel, 'glm-4.7');

    // Verify member received 'ai_reply' notification
    const notifs = await h.req('/api/notifications', { cookie: member.cookie });
    const notifItems = notifs.json?.items || notifs.json?.notifications || [];
    assert.ok(notifItems.some((n) => n.type === 'ai_reply'), 'Member should receive ai_reply notification');

    // Nested follow-up reply mentioning @ai inside the AI floor (multi-turn)
    mock.setMode('ok');
    const followUp = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: member.cookie,
      body: {
        parentId: aiRootReply.id,
        bodyMd: '@ai 请再展开讲讲第二点。',
      },
    });
    assert.equal(followUp.status, 201, followUp.text);
    assert.equal(followUp.json.aiTrigger?.status, 'queued');

    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 2);
    const secondMessages = mock.requests[1].body.messages;
    assert.ok(
      secondMessages.some((m) => m.role === 'assistant'),
      'Multi-turn follow-up must include previous assistant turn in messages',
    );

    const threadAfter = await h.req(`/api/threads/${threadId}`, { cookie: member.cookie });
    const rootWithChildren = threadAfter.json.replies.find((r) => r.id === aiRootReply.id);
    assert.ok(
      rootWithChildren.children.some((c) => c.author?.isAi),
      'AI follow-up should be nested as a child reply',
    );

    // Dedicated AI Employee Profile API (/api/blog/users/ai) & SSR (/u/ai)
    assert.equal(DEFAULT_AI_SETTINGS.displayName, '知山');
    assert.equal(DEFAULT_AI_SETTINGS.access.coinCost, 1);
    const aiProfileApi = await h.req('/api/blog/users/ai');
    assert.equal(aiProfileApi.status, 200);
    assert.equal(aiProfileApi.json.profile.kind, 'ai');
    assert.equal(aiProfileApi.json.profile.serial, 'AI-00');
    assert.equal(aiProfileApi.json.profile.profileUrl, '/u/ai');
    assert.equal(aiProfileApi.json.profile.ai.displayName, '知山');
    assert.ok(aiProfileApi.json.profile.stats.circleReplies >= 2);
    assert.ok(aiProfileApi.json.profile.recentActivities.length >= 2);
    assert.equal(aiProfileApi.json.profile.activitiesPagination.page, 1);
    assert.equal(aiProfileApi.json.profile.activitiesPagination.limit, 8);
    assert.ok(aiProfileApi.json.profile.activitiesPagination.total >= 2);

    // Public paginated activities endpoint (/api/ai/activities)
    const actsPage1 = await h.req('/api/ai/activities?scene=circle&page=1&limit=1');
    assert.equal(actsPage1.status, 200);
    assert.equal(actsPage1.json.items.length, 1);
    assert.ok(actsPage1.json.total >= 2);
    assert.equal(actsPage1.json.hasMore, true);
    const actsPage2 = await h.req('/api/ai/activities?scene=circle&page=2&limit=1');
    assert.equal(actsPage2.status, 200);
    assert.equal(actsPage2.json.items.length, 1);
    assert.notEqual(actsPage1.json.items[0].id, actsPage2.json.items[0].id);

    // Reply markdown renders demoted headings, tables, hr, task lists & math while blocking XSS/external images
    const richHtml = renderReplyMarkdown(
      [
        '## 小结',
        '### 要点',
        '- [x] 完成检查',
        '内弧按 $R_{\\text{inner}} = \\max(0,\\, R_{\\text{outer}} - w_{\\text{border}})$ 扣减，保证 $CR \\ge 4.5$。',
        '',
        '| 项 | 值 |',
        '| --- | --- |',
        '| A | 1 |',
        '',
        '![ext](https://evil.example/a.png) <script>alert(1)</script>',
      ].join('\n'),
    );
    assert.ok(richHtml.includes('<h4 class="md-c-h2">小结</h4>'), '## should render as demoted h4');
    assert.ok(richHtml.includes('<h5 class="md-c-h3">要点</h5>'), '### should render as demoted h5');
    assert.ok(richHtml.includes('class="md-math-inline"'), 'inline LaTeX math should render');
    assert.ok(richHtml.includes('<sub><span class="md-math-rm">inner</span></sub>'), '\\text inside subscript should render cleanly without placeholder leaks');
    assert.ok(!richHtml.includes('MATHRM'), 'no math placeholder tokens should ever leak');
    assert.ok(richHtml.includes('≥'), '\\ge should render as ≥');
    assert.ok(richHtml.includes('<table>'), 'GFM table should render');
    assert.ok(richHtml.includes('class="md-task-box"'), 'GFM task list should render');
    assert.ok(!richHtml.includes('<script>'), 'raw HTML script must be escaped');
    assert.ok(!richHtml.includes('<img '), 'external markdown images remain blocked in replies');

    const aiSsr = await h.req('/u/ai');
    assert.equal(aiSsr.status, 200);
    assert.ok(aiSsr.text.includes('知山 (@ai)'), 'SSR /u/ai title should render dedicated AI employee dossier');
  } finally {
    await h.cleanup();
    await mock.close();
  }
});

test('Article comments & guestbook @ai replies (direct + deferred upon moderation approval)', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('carol_reader', 'carol@example.com');

    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/v1`,
        model: 'glm-4.7',
        apiKey: 'sk-comment-gb-key',
        scenes: { circles: true, comments: true, guestbook: true },
        access: { minLevel: 1, cooldownSeconds: 0, dailyUserLimit: 20, dailyGlobalLimit: 100, coinCost: 0 },
      },
    });

    // Enable pre-moderation for both comments and guestbook
    await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: {
        commentModeration: 'pre_moderated',
        guestbookModeration: 'pre_moderated',
      },
    });

    // Publish a post for comment testing
    const postRes = await h.req('/api/admin/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'AI 评论测试文章',
        slug: 'ai-comment-test-post',
        contentMd: '本文讲解瑞士网格排版与语义令牌架构设计。',
        status: 'published',
      },
    });
    assert.equal(postRes.status, 201, postRes.text);

    // 1) Pre-moderated comment with @ai does NOT call LLM until approved
    const pendingCmt = await h.req('/api/blog/posts/ai-comment-test-post/comments', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 这篇文章讲了什么？', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(pendingCmt.status, 201, pendingCmt.text);
    assert.equal(pendingCmt.json.status, 'pending');
    await waitForAiQueueIdle(h.db, 5000);
    assert.equal(mock.requests.length, 0, 'Pre-moderated comment must not trigger AI before approval');

    // Approve comment -> triggers AI reply automatically
    const cmtId = pendingCmt.json.id;
    const approveCmt = await h.req(`/api/admin/comments/${cmtId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal(approveCmt.status, 200, approveCmt.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 1);

    const publicCmts = await h.req('/api/blog/posts/ai-comment-test-post/comments');
    const cmtTree = (publicCmts.json.comments || publicCmts.json.items || []).find((c) => c.id === cmtId);
    assert.ok(cmtTree?.replies?.some((r) => r.authorKind === 'ai'), 'Approved comment should receive nested AI reply');

    // 2) Pre-moderated guestbook entry with @ai triggers AI only after approval
    const pendingGb = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 留个脚印，祝站点长青！', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(pendingGb.status, 201, pendingGb.text);
    assert.equal(pendingGb.json.status, 'pending');
    const gbId = pendingGb.json.id;
    await waitForAiQueueIdle(h.db, 5000);
    assert.equal(mock.requests.length, 1);

    const approveGb = await h.req(`/api/guestbook/admin/messages/${gbId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'published' },
    });
    assert.equal(approveGb.status, 200, approveGb.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 2);

    const gbList = await h.req('/api/guestbook/messages');
    const gbEntry = (gbList.json.messages || gbList.json.items || []).find((m) => m.id === gbId);
    assert.ok(gbEntry?.aiReply?.bodyHtml, 'Guestbook entry should include embedded aiReply after approval');
    assert.equal(gbEntry.aiReply.model, 'glm-4.7');
  } finally {
    await h.cleanup();
    await mock.close();
  }
});

test('Quotas, cooldown, minLevel, staff exemption, Shanshi charge/refund on upstream failure & stale recovery', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('dave_eco', 'dave@example.com');

    // Give member 20 Shanshi and level 1 initially
    h.db.prepare('UPDATE users SET coin_balance = 20, coin_earned_total = 20, coin_level = 1 WHERE id = ?').run(
      member.user.id,
    );

    // Enable auto-publish guestbook for fast testing
    await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { guestbookModeration: 'auto_publish' },
    });

    // Configure minLevel=2, coinCost=5, cooldownSec=60, userDailyLimit=2, exemptStaff=true
    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/v1`,
        model: 'glm-4.7',
        apiKey: 'sk-eco-test-key',
        scenes: { circles: true, comments: true, guestbook: true },
        access: {
          minLevel: 2,
          cooldownSeconds: 60,
          dailyUserLimit: 2,
          dailyGlobalLimit: 50,
          coinCost: 5,
          staffExempt: true,
        },
      },
    });

    // 1) Level 1 member blocked by minLevel=2
    const lvFail = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 等级不足测试', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(lvFail.status, 201, lvFail.text);
    assert.equal(lvFail.json.aiTrigger?.status, 'skipped');
    assert.equal(lvFail.json.aiTrigger?.reason, 'level_too_low');

    // Promote member to Level 2
    h.db.prepare('UPDATE users SET coin_level = 2 WHERE id = ?').run(member.user.id);

    // 2) Upstream 500 failure -> atomic 5 SS charge then automatic full 5 SS refund
    const balBeforeFail = h.db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(member.user.id).coin_balance;
    mock.setMode('fail500');
    const failRun = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 触发一次上游 500 故障退款测试', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(failRun.status, 201, failRun.text);
    assert.equal(failRun.json.aiTrigger?.status, 'queued');
    assert.equal(failRun.json.aiTrigger?.coinCost, 5);
    const gbBonus = Number(failRun.json.coinReward?.delta || 0);

    await waitForAiQueueIdle(h.db, 10000);

    const afterFailUser = h.db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(member.user.id);
    assert.equal(
      afterFailUser.coin_balance,
      balBeforeFail + gbBonus,
      'Shanshi must be fully refunded on upstream LLM failure',
    );

    const ledgerKinds = h.db
      .prepare('SELECT kind, delta FROM coin_ledger WHERE user_id = ? ORDER BY created_at ASC')
      .all(member.user.id);
    assert.ok(ledgerKinds.some((r) => r.kind === 'ai_invoke_cost' && r.delta === -5));
    assert.ok(ledgerKinds.some((r) => r.kind === 'ai_invoke_refund' && r.delta === 5));

    // 3) Failed calls do NOT penalize cooldown -> immediate retry succeeds & deducts 5 SS
    mock.setMode('ok');
    const retryOk = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 失败后立即重试应成功', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(retryOk.status, 201, retryOk.text);
    assert.equal(retryOk.json.aiTrigger?.status, 'queued');
    await waitForAiQueueIdle(h.db, 10000);

    // 4) Immediately calling again after a successful invocation triggers cooldown
    const coolBlocked = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 成功后立即再试应触发冷却', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(coolBlocked.status, 201, coolBlocked.text);
    assert.equal(coolBlocked.json.aiTrigger?.status, 'skipped');
    assert.equal(coolBlocked.json.aiTrigger?.reason, 'cooldown');

    // 4) Stale invocation recovery after server restart marks failed & refunds Shanshi
    const nowIso = new Date().toISOString();
    h.db.prepare('UPDATE users SET coin_balance = 15 WHERE id = ?').run(member.user.id);
    h.db
      .prepare(
        `INSERT INTO ai_invocations (id, scene, source_id, trigger_user_id, provider, model, status, coin_cost, coin_refunded, created_at)
         VALUES ('inv-stale-crash', 'guestbook', 'gb-stale', ?, 'openai', 'glm-4.7', 'generating', 5, 0, ?)`,
      )
      .run(member.user.id, nowIso);
    const recovered = recoverStaleAiInvocations(h.db);
    assert.equal(recovered, 1);
    const staleRow = h.db.prepare("SELECT status, coin_refunded, error_code FROM ai_invocations WHERE id = 'inv-stale-crash'").get();
    assert.equal(staleRow.status, 'failed');
    assert.equal(staleRow.coin_refunded, 1);
    assert.equal(staleRow.error_code, 'server_restarted');
    const afterRecoverUser = h.db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(member.user.id);
    assert.equal(afterRecoverUser.coin_balance, 20, 'Stale invocation recovery must refund Shanshi');

    // 5) Admin invocations log & KPI endpoint works
    const logsRes = await h.req('/api/admin/ai/invocations', { cookie: adminCookie });
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.json.total >= 2);
    assert.ok(logsRes.json.summary.todayFailed >= 2);
    assert.ok(logsRes.json.summary.weekRefundedCoins >= 10);
  } finally {
    await h.cleanup();
    await mock.close();
  }
});

test('Multimodal vision: first-party uploads forwarded as image_url, locked/external ignored, graceful text-only fallback on 400', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('vision_tester', 'vision@example.com');

    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/api/coding/paas/v4`,
        model: 'glm-5.3-flash',
        apiKey: 'sk-vision-test-key',
        scenes: { circles: true, comments: true, guestbook: true },
        access: { minLevel: 1, cooldownSeconds: 0, dailyUserLimit: 20, dailyGlobalLimit: 100, coinCost: 0 },
      },
    });

    // Write a valid 1x1 PNG under first-party uploadsDir
    const sampleDir = join(h.uploadsDir, '2026', '11');
    mkdirSync(sampleDir, { recursive: true });
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    writeFileSync(join(sampleDir, 'public-shot.png'), tinyPng);
    writeFileSync(join(sampleDir, 'locked-secret.png'), tinyPng);

    const circleRes = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'vision-lab', name: '视觉实验室', descriptionMd: '视觉测试圈', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(circleRes.status, 201, circleRes.text);
    await h.req('/api/circles/vision-lab/join', { method: 'POST', cookie: member.cookie });

    // 1) Thread with first-party upload image + external URL + locked image -> only public first-party image sent
    const t1 = await h.req('/api/circles/vision-lab/threads', {
      method: 'POST',
      cookie: member.cookie,
      body: {
        title: '视觉测试主贴',
        kind: 'resource',
        contentMd: '@ai 请看这张公开截图：![public](/uploads/2026/11/public-shot.png) 以及外链 ![ext](https://evil.example/a.png)',
        resource: { url: 'https://example.com/vision-doc', category: 'design', pricing: 'free' },
        unlockPrice: 10,
        lockedContentMd: '付费图 ![secret](/uploads/2026/11/locked-secret.png)',
      },
    });
    assert.equal(t1.status, 201, t1.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 1);

    const userMsg1 = mock.requests[0].body.messages.find((m) => m.role === 'user');
    assert.ok(Array.isArray(userMsg1.content), 'Multimodal message should serialize content as array');
    const imgParts1 = userMsg1.content.filter((p) => p.type === 'image_url');
    assert.equal(imgParts1.length, 1, 'Exactly 1 public first-party image should be forwarded (external & locked excluded)');
    assert.ok(imgParts1[0].image_url.url.startsWith('data:image/png;base64,'));

    // 2) Text-only model rejecting image_url (HTTP 400) -> auto-retries cleanly as text-only without failing
    mock.clearRequests();
    mock.setMode('reject_vision');
    const t2 = await h.req('/api/circles/vision-lab/threads', {
      method: 'POST',
      cookie: member.cookie,
      body: {
        title: '纯文本模型降级测试',
        kind: 'discussion',
        contentMd: '@ai 看看这张图 ![public](/uploads/2026/11/public-shot.png)',
      },
    });
    assert.equal(t2.status, 201, t2.text);
    await waitForAiQueueIdle(h.db, 10000);

    assert.equal(mock.requests.length, 2, 'Should try multimodal first, then auto-fallback to text-only on 400');
    const fallbackUserMsg = mock.requests[1].body.messages.find((m) => m.role === 'user');
    assert.equal(typeof fallbackUserMsg.content, 'string', 'Fallback request must strip images and send plain string');

    const threadAfter = await h.req(`/api/threads/${t2.json.thread.id}`, { cookie: member.cookie });
    assert.ok(
      threadAfter.json.replies.some((r) => r.author?.isAi),
      'AI reply should still succeed via text-only fallback',
    );
  } finally {
    await h.cleanup();
    await mock.close();
  }
});

test('Reasoning recovery, reasoning_effort 400 fallback, floor-host context labeling, and viewer-scoped recent failed cards', async () => {
  resetAiProviderQuirks();
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const alice = await h.registerMember('reason_alice', 'alice_r@example.com');
    const bob = await h.registerMember('reason_bob', 'bob_r@example.com');

    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/api/coding/paas/v4`,
        model: 'glm-5.3-flash',
        apiKey: 'sk-reason-test-key',
        maxTokens: 2048,
        scenes: { circles: true, comments: true, guestbook: true },
        access: { minLevel: 1, cooldownSeconds: 0, dailyUserLimit: 30, dailyGlobalLimit: 200, coinCost: 0 },
      },
    });

    const circleRes = await h.req('/api/admin/circles', {
      method: 'POST',
      cookie: adminCookie,
      body: { slug: 'reason-lab', name: '推理测试圈', descriptionMd: '测试推理恢复', visibility: 'public', joinMode: 'open' },
    });
    assert.equal(circleRes.status, 201, circleRes.text);
    await h.req('/api/circles/reason-lab/join', { method: 'POST', cookie: alice.cookie });
    await h.req('/api/circles/reason-lab/join', { method: 'POST', cookie: bob.cookie });

    // Create thread + a root floor by Bob
    const tRes = await h.req('/api/circles/reason-lab/threads', {
      method: 'POST',
      cookie: bob.cookie,
      body: { title: 'SQLite WAL 备份探讨', kind: 'discussion', contentMd: '主贴内容讨论 WAL checkpoint。' },
    });
    assert.equal(tRes.status, 201, tRes.text);
    const threadId = tRes.json.thread.id;

    const floorRes = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: bob.cookie,
      body: { bodyMd: '层主补充：推荐用 Litestream 实时流式备份到 R2。' },
    });
    assert.equal(floorRes.status, 201, floorRes.text);
    const floorId = floorRes.json.reply.id;

    // 1) Reasoning model exhausts max_tokens on first call -> auto-retries with thinking.disabled & succeeds
    mock.clearRequests();
    mock.setMode('reasoning_empty_unless_disabled');
    const r1 = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 层主说的什么？' },
    });
    assert.equal(r1.status, 201, r1.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 2, 'Should retry once with thinking disabled after empty reasoning response');
    assert.deepEqual(mock.requests[1].body.thinking, { type: 'disabled' });
    assert.ok(mock.requests[1].body.max_tokens >= 4096, 'Retry should boost max_tokens');

    // Verify floor host content is clearly labeled in prompt
    const promptDump = JSON.stringify(mock.requests[1].body.messages);
    assert.ok(promptDump.includes('层主：'), 'Prompt must explicitly label the root floor author');
    assert.ok(promptDump.includes('Litestream 实时流式备份到 R2'), 'Prompt must include root floor body');

    // Second call on same endpoint should remember preferDisableThinking and succeed in 1 request
    mock.clearRequests();
    const r2 = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 再总结一句' },
    });
    assert.equal(r2.status, 201, r2.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 1, 'Cached thinking-disabled quirk should avoid extra round-trip');
    assert.deepEqual(mock.requests[0].body.thinking, { type: 'disabled' });

    // 2) Upstream rejecting reasoning_effort with HTTP 400 -> auto-strips and caches skipReasoningEffort
    resetAiProviderQuirks();
    mock.clearRequests();
    mock.setMode('reject_reasoning_effort');
    const r3 = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 测试老模型兼容' },
    });
    assert.equal(r3.status, 201, r3.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 2, 'Should strip reasoning_effort on 400 and retry once');
    assert.equal(mock.requests[1].body.reasoning_effort, undefined);

    mock.clearRequests();
    const r4 = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 再次验证缓存跳过' },
    });
    assert.equal(r4.status, 201, r4.text);
    await waitForAiQueueIdle(h.db, 10000);
    assert.equal(mock.requests.length, 1, 'Cached skipReasoningEffort should succeed in 1 call');

    // 3) Persistent failure records latency_ms, exposes failed status card ONLY to triggering user, and clears after subsequent success
    resetAiProviderQuirks();
    mock.clearRequests();
    mock.setMode('always_reasoning_empty');
    const rFail = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 模拟持续空响应' },
    });
    assert.equal(rFail.status, 201, rFail.text);
    const failInvId = rFail.json.aiTrigger.invocationId;
    await waitForAiQueueIdle(h.db, 10000);

    const statusPoll = await h.req(`/api/ai/invocations/${failInvId}`, { cookie: alice.cookie });
    assert.equal(statusPoll.status, 200);
    assert.equal(statusPoll.json.invocation.status, 'failed');
    assert.equal(statusPoll.json.invocation.errorCode, 'ai_reasoning_truncated');
    assert.ok(statusPoll.json.invocation.latencyMs > 0, 'Failed invocation should persist positive latencyMs');

    const aliceView = await h.req(`/api/threads/${threadId}`, { cookie: alice.cookie });
    const aliceFailed = aliceView.json.pendingAiInvocations.filter((i) => i.status === 'failed' && i.parentId === floorId);
    assert.equal(aliceFailed.length, 1, 'Triggering user should see recent failed AI card in floor');
    assert.equal(aliceFailed[0].errorCode, 'ai_reasoning_truncated');

    const bobView = await h.req(`/api/threads/${threadId}`, { cookie: bob.cookie });
    const bobFailed = bobView.json.pendingAiInvocations.filter((i) => i.status === 'failed');
    assert.equal(bobFailed.length, 0, 'Other viewers must not see another member’s personal failed AI card');

    // Subsequent successful call on same floor supersedes old failed card
    mock.setMode('ok');
    const rRecover = await h.req(`/api/threads/${threadId}/replies`, {
      method: 'POST',
      cookie: alice.cookie,
      body: { replyToId: floorId, bodyMd: '@ai 恢复后重新提问' },
    });
    assert.equal(rRecover.status, 201, rRecover.text);
    await waitForAiQueueIdle(h.db, 10000);

    const aliceAfter = await h.req(`/api/threads/${threadId}`, { cookie: alice.cookie });
    const remainingFailed = aliceAfter.json.pendingAiInvocations.filter(
      (i) => i.status === 'failed' && i.parentId === floorId,
    );
    assert.equal(remainingFailed.length, 0, 'Newer successful AI reply in same floor should clear old failed card');
  } finally {
    resetAiProviderQuirks();
    await h.cleanup();
    await mock.close();
  }
});

test('Market 2.0 @AI props: ai_free_pass zero-cost invocation & ai_quota_boost (+3 daily limit + cooldown clear)', async () => {
  const mock = await startMockLlm();
  const h = await startHarness();
  try {
    const adminCookie = await h.loginAdmin();
    const member = await h.registerMember('ai_props_user', 'aiprops@example.com');

    // Fund member & promote to active
    await h.req('/api/admin/economy/adjust', {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: member.user.id, delta: 500, reason: 'AI props test' },
    });
    await h.req('/api/admin/settings', {
      method: 'PATCH',
      cookie: adminCookie,
      body: { guestbookModeration: 'auto_publish' },
    });
    // Configure dailyUserLimit = 1, cooldown = 120s, coinCost = 10
    await h.req('/api/admin/ai/config', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        enabled: true,
        provider: 'openai',
        baseUrl: `${mock.baseUrl}/v1`,
        model: 'glm-4.7',
        apiKey: 'sk-ai-props-key',
        scenes: { circles: true, comments: true, guestbook: true },
        access: {
          minLevel: 1,
          cooldownSeconds: 120,
          dailyUserLimit: 1,
          dailyGlobalLimit: 50,
          coinCost: 10,
          staffExempt: true,
        },
      },
    });

    // 1) Buy 1 ai_free_pass + 1 ai_quota_boost
    const bPass = await h.req('/api/economy/shop/buy', {
      method: 'POST',
      cookie: member.cookie,
      body: { itemKey: 'ai_free_pass' },
    });
    assert.equal(bPass.status, 200);
    const bBoost = await h.req('/api/economy/shop/buy', {
      method: 'POST',
      cookie: member.cookie,
      body: { itemKey: 'ai_quota_boost' },
    });
    assert.equal(bBoost.status, 200);

    // 2) First @ai call auto-consumes ai_free_pass -> 0 SS deducted & usedAiPass=true
    const balBefore = h.db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(member.user.id).coin_balance;
    const g1 = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 免单召唤券测试', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(g1.status, 201, g1.text);
    assert.equal(g1.json.aiTrigger?.status, 'queued');
    assert.equal(g1.json.aiTrigger?.coinCost, 0);
    assert.equal(g1.json.aiTrigger?.usedAiPass, true);
    const gbBonus1 = Number(g1.json.coinReward?.delta || 0);
    await waitForAiQueueIdle(h.db, 10000);
    const balAfterPass = h.db.prepare('SELECT coin_balance FROM users WHERE id = ?').get(member.user.id).coin_balance;
    assert.equal(balAfterPass, balBefore + gbBonus1, 'ai_free_pass must charge 0 SS');

    // 3) Second immediate call blocked by cooldown / daily limit
    const gBlocked = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 应该被拦截', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(gBlocked.status, 201);
    assert.equal(gBlocked.json.aiTrigger?.status, 'skipped');
    assert.ok(['cooldown', 'user_daily_limit'].includes(gBlocked.json.aiTrigger?.reason));

    // 4) Activate ai_quota_boost in bag -> clears cooldown AND raises today's daily limit from 1 -> 4
    const useBoost = await h.req('/api/economy/bag/use', {
      method: 'POST',
      cookie: member.cookie,
      body: { itemKey: 'ai_quota_boost' },
    });
    assert.equal(useBoost.status, 200);
    assert.equal(useBoost.json.aiQuotaBonusToday, 3);
    assert.equal(useBoost.json.cooldownCleared, true);

    // 5) Immediately invoke @ai again -> succeeds (uses regular 10 SS since free pass was spent)
    const g2 = await h.req('/api/guestbook/messages', {
      method: 'POST',
      cookie: member.cookie,
      body: { body: '@ai 扩容且清冷却后立即召唤成功', seed: randomUUID(), requestId: randomUUID() },
    });
    assert.equal(g2.status, 201, g2.text);
    assert.equal(g2.json.aiTrigger?.status, 'queued');
    assert.equal(g2.json.aiTrigger?.coinCost, 10);
    await waitForAiQueueIdle(h.db, 10000);
  } finally {
    await h.cleanup();
    await mock.close();
  }
});
