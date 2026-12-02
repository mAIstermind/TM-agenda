import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * AI proxy for TM-agenda.
 *
 * The client (`src/services/gemini.ts`) POSTs { prompt, systemInstruction, provider }
 * to `/api/ai-proxy` and expects `{ text }` back. This function is that endpoint.
 *
 * Provider order: requested provider first, then Gemini -> OpenAI -> OpenRouter -> OpenCode.
 * Keys are read server-side, falling back to the VITE_ names that already exist in the
 * Vercel project so no re-configuration is required.
 */

type Provider = 'gemini' | 'openai' | 'openrouter' | 'opencode';

interface Attempt {
  provider: Provider;
  model: string;
  status: number;
  error: string;
}

const DEFAULT_CHAIN: Provider[] = ['gemini', 'openai', 'openrouter', 'opencode'];

const RETRYABLE = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_OUTPUT_TOKENS = 8192;

function env(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value && String(value).trim()) return String(value).trim();
  }
  return '';
}

function models(list: string[], fallback: string[]): string[] {
  const configured = list.filter(Boolean);
  return configured.length ? configured : fallback;
}

const GEMINI_MODELS = models(
  env('GEMINI_MODELS').split(',').map((m) => m.trim()).filter(Boolean),
  // gemini-2.5-flash is retired for new keys; the -lite model is the reliable free tier.
  ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash']
);

const OPENAI_MODELS = models(
  env('OPENAI_MODELS').split(',').map((m) => m.trim()).filter(Boolean),
  ['gpt-4.1-mini', 'gpt-4o-mini']
);

const OPENROUTER_MODELS = models(
  env('OPENROUTER_MODELS').split(',').map((m) => m.trim()).filter(Boolean),
  ['google/gemini-2.5-flash', 'openai/gpt-4o-mini']
);

const OPENCODE_MODELS = models(
  env('OPENCODE_MODELS').split(',').map((m) => m.trim()).filter(Boolean),
  ['gpt-4o-mini']
);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function postJson(url: string, headers: Record<string, string>, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await response.text();
    let data: any = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = { raw };
    }
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function describe(data: any, fallback: string): string {
  if (!data) return fallback;
  if (typeof data === 'string') return data;
  const value = data?.error?.message ?? data?.error ?? data?.message ?? data?.raw ?? fallback;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function openAiBody(prompt: string, systemInstruction: string, model: string) {
  return {
    model,
    messages: [
      { role: 'system', content: systemInstruction || 'Return ONLY JSON. No preamble.' },
      { role: 'user', content: prompt },
    ],
    temperature: 0.4,
    max_tokens: MAX_OUTPUT_TOKENS,
    response_format: { type: 'json_object' },
  };
}

function openAiText(data: any): string {
  return String(data?.choices?.[0]?.message?.content ?? '').trim();
}

async function callGemini(prompt: string, systemInstruction: string, record: (a: Attempt) => void) {
  const key = env('GEMINI_API_KEY', 'GOOGLE_API_KEY', 'VITE_GEMINI_API_KEY');
  if (!key) throw new Error('Gemini key not configured');

  let lastError = 'Gemini exhausted';
  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { ok, status, data } = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { 'x-goog-api-key': key },
        {
          systemInstruction: { parts: [{ text: systemInstruction || 'Return ONLY JSON.' }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            responseMimeType: 'application/json',
          },
        }
      );

      if (ok) {
        const text = (data?.candidates?.[0]?.content?.parts || [])
          .map((p: any) => p?.text || '')
          .join('')
          .trim();
        if (text) return { text, model };
        lastError = `${model}: empty response`;
      } else {
        lastError = `${model}: ${status} ${describe(data, 'request failed')}`;
        record({ provider: 'gemini', model, status, error: lastError });
        if (!RETRYABLE.has(status)) break;
      }
      if (attempt === 1) await sleep(800);
    }
  }
  throw new Error(lastError);
}

async function callOpenAiCompatible(
  provider: 'openai' | 'openrouter' | 'opencode',
  prompt: string,
  systemInstruction: string,
  record: (a: Attempt) => void
) {
  const config = {
    openai: {
      url: 'https://api.openai.com/v1/chat/completions',
      key: env('OPENAI_API_KEY', 'VITE_OPENAI_API_KEY'),
      models: OPENAI_MODELS,
      headers: {} as Record<string, string>,
    },
    openrouter: {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      key: env('OPENROUTER_API_KEY', 'VITE_OPENROUTER_API_KEY'),
      models: OPENROUTER_MODELS,
      headers: { 'HTTP-Referer': 'https://agenda.inspiringspeakerspdc.com', 'X-Title': 'TM Agenda' },
    },
    opencode: {
      url: `${env('OPENCODE_BASE_URL') || 'https://opencode.ai/inference/openai/v1'}/chat/completions`,
      key: env('OPENCODE_API_KEY', 'VITE_OPENCODE_API_KEY'),
      models: OPENCODE_MODELS,
      headers: {},
    },
  }[provider];

  if (!config.key) throw new Error(`${provider} key not configured`);

  let lastError = `${provider} exhausted`;
  for (const model of config.models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { ok, status, data } = await postJson(
        config.url,
        { Authorization: `Bearer ${config.key}`, ...config.headers },
        openAiBody(prompt, systemInstruction, model)
      );

      if (ok) {
        const text = openAiText(data);
        if (text) return { text, model };
        lastError = `${provider}/${model}: empty response`;
      } else {
        lastError = `${provider}/${model}: ${status} ${describe(data, 'request failed')}`;
        record({ provider, model, status, error: lastError });
        if (!RETRYABLE.has(status)) break;
      }
      if (attempt === 1) await sleep(800);
    }
  }
  throw new Error(lastError);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body || {};
  const prompt = String(body.prompt || '').trim();
  const systemInstruction = String(body.systemInstruction || '').trim();
  const requested = String(body.provider || 'gemini').toLowerCase() as Provider;

  if (!prompt) {
    res.status(400).json({ error: 'Missing "prompt" in request body.' });
    return;
  }

  const chain: Provider[] = [
    ...(DEFAULT_CHAIN.includes(requested) ? [requested] : []),
    ...DEFAULT_CHAIN.filter((p) => p !== requested),
  ];

  const attempts: Attempt[] = [];
  const record = (a: Attempt) => attempts.push(a);

  for (const provider of chain) {
    try {
      const result =
        provider === 'gemini'
          ? await callGemini(prompt, systemInstruction, record)
          : await callOpenAiCompatible(provider, prompt, systemInstruction, record);

      res.status(200).json({
        text: result.text,
        provider,
        model: result.model,
        fallbacks: attempts.length,
      });
      return;
    } catch (error: any) {
      attempts.push({
        provider,
        model: '-',
        status: 0,
        error: String(error?.message || error),
      });
    }
  }

  console.error('All AI providers failed:', JSON.stringify(attempts));
  res.status(502).json({
    error: `All AI providers failed. Last error: ${attempts[attempts.length - 1]?.error || 'unknown'}`,
    attempts,
  });
}

function safeParse(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}
