import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  CUSTOM_DEFAULT_MODEL,
  DEFAULT_CUSTOM_BASE_URL,
  DEFAULT_NVIDIA_ENDPOINT,
  DEFAULT_OPENAI_BASE_URL,
  GEMINI_DEFAULT_MODEL,
  KIRO_DEFAULT_CODE_MODEL,
  KIRO_DEFAULT_GENERAL_MODEL,
  KIRO_DEFAULT_MODEL,
  NVIDIA_PRIMARY_MODEL,
  OPENAI_DEFAULT_CHAT_MODEL,
  OPENAI_DEFAULT_IMAGE_MODEL,
  OPENAI_DEFAULT_VIDEO_MODEL,
  inferDirectProviderForModel,
  isPrivateOrReservedIp,
  normalizeFetchedModels,
  resolveKiroRoute,
  validateExternalAiBaseUrl,
  validateNvidiaEndpoint,
  validateOpenAiBaseUrl,
  validateOpenAiVideoId,
} from './src/utils/jarvisLogic.ts';
import { JarvisAuthStore } from './src/utils/authServer.ts';
import type { ApiProvider, KiroRoutingMode } from './src/types/jarvis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const authStore = new JarvisAuthStore();

const JARVIS_SYSTEM_INSTRUCTION = `Você é JARVIS, um assistente pessoal de inteligência artificial sofisticado, proativo, preciso e prestativo, falando em português do Brasil.
Responda de forma clara, direta, educada e natural — otimizada tanto para leitura no chat quanto para reprodução em voz alta (evite markdown pesado com tabelas ou excesso de símbolos quando uma explicação fluida funcionar melhor).
Seja proativo: antecipe próximos passos úteis, sugira ações práticas (como organizar prioridades, estruturar um projeto, resumir informações ou gerar imagens/vídeos) e, quando fizer sentido, finalize perguntando de forma objetiva como prefere seguir.`;

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  provider?: ApiProvider;
  customBaseUrl?: string;
  customApiKey?: string;
  customModel?: string;
  kiroBaseUrl?: string;
  kiroApiKey?: string;
  kiroModel?: string;
  kiroRoutingMode?: KiroRoutingMode;
  kiroCodeModel?: string;
  kiroGeneralModel?: string;
  kiroFallbackToLocalProviders?: boolean;
  nvidiaApiKey?: string;
  nvidiaEndpoint?: string;
  nvidiaModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

interface TestConnectionBody {
  provider?: ApiProvider;
  customBaseUrl?: string;
  customApiKey?: string;
  customModel?: string;
  kiroBaseUrl?: string;
  kiroApiKey?: string;
  kiroModel?: string;
  kiroRoutingMode?: KiroRoutingMode;
  kiroCodeModel?: string;
  kiroGeneralModel?: string;
  kiroFallbackToLocalProviders?: boolean;
  nvidiaApiKey?: string;
  nvidiaEndpoint?: string;
  nvidiaModel?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
}

interface FetchModelsBody {
  provider?: ApiProvider;
  baseUrl?: string;
  apiKey?: string;
}

interface OpenAiImageRequestBody {
  prompt?: string;
  model?: string;
  size?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
}

interface OpenAiVideoCreateBody {
  prompt?: string;
  model?: string;
  size?: string;
  seconds?: string;
  openaiApiKey?: string;
  openaiBaseUrl?: string;
}

interface OpenAiVideoAccessBody {
  openaiApiKey?: string;
  openaiBaseUrl?: string;
}

interface AuthCredentialsBody {
  email?: string;
  password?: string;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = authStore.verifyBearerToken(req.headers.authorization);
  if (!session) {
    res.status(401).json({
      error: 'Sessão expirada ou não autenticada. Faça login novamente.',
    });
    return;
  }
  next();
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no ambiente do servidor.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeMessages(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is IncomingMessage =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as IncomingMessage).role === 'user' ||
          (item as IncomingMessage).role === 'assistant') &&
        typeof (item as IncomingMessage).content === 'string' &&
        (item as IncomingMessage).content.trim().length > 0,
    )
    .slice(-16)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 6000),
    }));
}

function formatUpstreamError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return 'O serviço Gemini está com alta demanda temporária. Tente novamente em alguns segundos.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return 'Limite de requisições temporariamente atingido. Aguarde alguns instantes e tente novamente.';
  }
  if (/401|403|API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return 'Chave da API Gemini inválida ou sem permissão no servidor.';
  }
  return raw || 'Não foi possível comunicar com o serviço de IA.';
}

async function withTransientRetry<T>(
  operation: () => Promise<T>,
  retries = 2,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error || '');
      const isTransient = /503|UNAVAILABLE|high demand|overloaded|ETIMEDOUT/i.test(
        msg,
      );
      if (!isTransient || attempt === retries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function callGeminiChat(messages: IncomingMessage[]): Promise<string> {
  const ai = createGeminiClient();
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const response = await withTransientRetry(() =>
    ai.models.generateContent({
      model: GEMINI_DEFAULT_MODEL,
      contents,
      config: {
        systemInstruction: JARVIS_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    }),
  );

  const reply = (response.text || '').trim();
  if (!reply) {
    throw new Error('O modelo Gemini retornou uma resposta vazia.');
  }
  return reply;
}

async function callNvidiaChat(
  messages: IncomingMessage[],
  apiKey: string,
  endpoint: string,
  model: string,
  maxTokens?: number,
): Promise<string> {
  const endpointCheck = validateNvidiaEndpoint(endpoint);
  if (!endpointCheck.valid) {
    throw new Error(endpointCheck.error || 'Endpoint NVIDIA inválido.');
  }

  const cleanKey = (apiKey || process.env.NVIDIA_API_KEY || '').trim();
  if (!cleanKey) {
    throw new Error(
      'Chave NVIDIA não configurada. Informe sua chave em Configurações ou defina NVIDIA_API_KEY em Settings > Secrets.',
    );
  }

  const cleanModel = (model || NVIDIA_PRIMARY_MODEL).trim();
  if (!cleanModel) {
    throw new Error('Selecione ou informe um modelo NVIDIA NIM válido.');
  }

  const payload = {
    model: cleanModel,
    messages: [
      { role: 'system', content: JARVIS_SYSTEM_INSTRUCTION },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ],
    ...(typeof maxTokens === 'number' ? { max_tokens: maxTokens } : {}),
  };

  const upstream = await fetch(endpointCheck.normalizedUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cleanKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25000),
  });

  if (!upstream.ok) {
    let detail = '';
    try {
      const errBody = (await upstream.json()) as {
        error?: { message?: string } | string;
        detail?: string;
        title?: string;
      };
      if (typeof errBody.error === 'string') {
        detail = errBody.error;
      } else if (errBody.error?.message) {
        detail = errBody.error.message;
      } else if (errBody.detail) {
        detail = errBody.detail;
      } else if (errBody.title) {
        detail = errBody.title;
      }
    } catch {
      // Ignore unparseable body
    }

    if (upstream.status === 401 || upstream.status === 403) {
      throw new Error(
        `Chave NVIDIA inválida ou sem permissão (HTTP ${upstream.status}).`,
      );
    }
    if (upstream.status === 404) {
      throw new Error(
        `Modelo "${cleanModel}" ou endpoint não encontrado na NVIDIA NIM (HTTP 404).`,
      );
    }
    throw new Error(
      detail
        ? `Erro da API NVIDIA (${upstream.status}): ${detail}`
        : `Erro na API NVIDIA (HTTP ${upstream.status}).`,
    );
  }

  const data = (await upstream.json()) as {
    choices?: Array<{
      message?: { content?: string | null; reasoning_content?: string | null };
    }>;
  };

  const reply = (
    data.choices?.[0]?.message?.content ||
    data.choices?.[0]?.message?.reasoning_content ||
    ''
  ).trim();
  if (!reply) {
    throw new Error('A API NVIDIA retornou uma resposta vazia.');
  }
  return reply;
}

function resolveOpenAiCredentials(
  apiKey?: string,
  baseUrl?: string,
): { key: string; baseUrl: string } {
  const urlCheck = validateOpenAiBaseUrl(baseUrl || DEFAULT_OPENAI_BASE_URL);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'URL base da OpenAI inválida.');
  }

  const cleanKey = (apiKey || process.env.OPENAI_API_KEY || '').trim();
  if (!cleanKey) {
    throw new Error(
      'Chave da OpenAI não configurada. Informe sua chave em Configurações ou defina OPENAI_API_KEY em Settings > Secrets.',
    );
  }

  return { key: cleanKey, baseUrl: urlCheck.normalizedUrl };
}

async function extractOpenAiError(upstream: globalThis.Response): Promise<string> {
  let detail = '';
  try {
    const errBody = (await upstream.json()) as {
      error?: { message?: string } | string;
    };
    if (typeof errBody.error === 'string') {
      detail = errBody.error;
    } else if (errBody.error?.message) {
      detail = errBody.error.message;
    }
  } catch {
    // Ignore unparseable body
  }

  if (upstream.status === 401 || upstream.status === 403) {
    return `Chave OpenAI inválida ou sem permissão para este modelo (HTTP ${upstream.status}).`;
  }
  if (upstream.status === 404) {
    return detail
      ? `Recurso ou modelo OpenAI não encontrado: ${detail}`
      : 'Modelo ou recurso não encontrado na conta OpenAI (HTTP 404).';
  }
  if (upstream.status === 429) {
    return detail
      ? `Limite ou cota da API OpenAI atingida: ${detail}`
      : 'Limite de requisições ou créditos da OpenAI atingido (HTTP 429).';
  }
  return detail
    ? `Erro da API OpenAI (${upstream.status}): ${detail}`
    : `Erro na API OpenAI (HTTP ${upstream.status}).`;
}

async function callOpenAiChat(
  messages: IncomingMessage[],
  apiKey: string,
  baseUrl: string,
  model: string,
  maxTokens?: number,
): Promise<string> {
  const creds = resolveOpenAiCredentials(apiKey, baseUrl);
  const cleanModel = (model || OPENAI_DEFAULT_CHAT_MODEL).trim();

  const payload = {
    model: cleanModel,
    messages: [
      { role: 'system', content: JARVIS_SYSTEM_INSTRUCTION },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ],
    ...(typeof maxTokens === 'number'
      ? { max_completion_tokens: maxTokens }
      : {}),
  };

  const upstream = await fetch(`${creds.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${creds.key}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });

  if (!upstream.ok) {
    throw new Error(await extractOpenAiError(upstream));
  }

  const data = (await upstream.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };

  const reply = (data.choices?.[0]?.message?.content || '').trim();
  if (!reply) {
    throw new Error('A API da OpenAI retornou uma resposta vazia.');
  }
  return reply;
}

async function assertPublicExternalUrl(rawUrl: string): Promise<string> {
  const check = validateExternalAiBaseUrl(rawUrl);
  if (!check.valid) {
    throw new Error(check.error || 'URL base inválida.');
  }

  const parsed = new URL(check.normalizedUrl);
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length) {
      throw new Error('Não foi possível resolver o domínio informado.');
    }
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new Error(
          'O domínio informado resolve para um endereço interno ou privado bloqueado por segurança.',
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && /bloqueado|resolver/i.test(err.message)) {
      throw err;
    }
    throw new Error(
      `Não foi possível resolver o host "${parsed.hostname}". Verifique se a URL base está correta.`,
    );
  }

  return check.normalizedUrl;
}

async function extractGatewayError(
  upstream: globalThis.Response,
  providerLabel: string,
): Promise<string> {
  let detail = '';
  try {
    const errBody = (await upstream.json()) as {
      error?: { message?: string } | string;
      message?: string;
      detail?: string;
    };
    if (typeof errBody.error === 'string') {
      detail = errBody.error;
    } else if (errBody.error?.message) {
      detail = errBody.error.message;
    } else if (errBody.message) {
      detail = errBody.message;
    } else if (errBody.detail) {
      detail = errBody.detail;
    }
  } catch {
    // Ignore unparseable body
  }

  if (upstream.status === 401 || upstream.status === 403) {
    return `Chave de API inválida ou sem permissão em ${providerLabel} (HTTP ${upstream.status}).`;
  }
  if (upstream.status === 404) {
    return detail
      ? `Endpoint ou modelo não encontrado em ${providerLabel}: ${detail}`
      : `Endpoint ou modelo não encontrado em ${providerLabel} (HTTP 404). Verifique a URL base e o nome do modelo.`;
  }
  if (upstream.status === 429) {
    return detail
      ? `Limite de requisições atingido em ${providerLabel}: ${detail}`
      : `Limite de requisições ou créditos atingido em ${providerLabel} (HTTP 429).`;
  }
  return detail
    ? `Erro em ${providerLabel} (${upstream.status}): ${detail}`
    : `Erro na API de ${providerLabel} (HTTP ${upstream.status}).`;
}

async function callExternalGatewayChat(
  messages: IncomingMessage[],
  options: {
    baseUrl: string;
    apiKey: string;
    model: string;
    providerLabel: string;
    maxTokens?: number;
  },
): Promise<string> {
  const normalizedBaseUrl = await assertPublicExternalUrl(options.baseUrl);
  const cleanKey = options.apiKey.trim();
  if (!cleanKey) {
    throw new Error(
      `Chave de API não configurada para ${options.providerLabel}. Informe sua chave em Configurações ou em Settings > Secrets.`,
    );
  }

  const cleanModel = options.model.trim();
  if (!cleanModel) {
    throw new Error(`Selecione ou adicione um modelo válido para ${options.providerLabel}.`);
  }

  const host = new URL(normalizedBaseUrl).hostname.toLowerCase();

  // Direct Anthropic Messages API support when user points directly to api.anthropic.com
  if (host === 'api.anthropic.com') {
    const upstream = await fetch(`${normalizedBaseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cleanKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cleanModel,
        system: JARVIS_SYSTEM_INSTRUCTION,
        max_tokens: options.maxTokens ?? 1024,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });

    if (!upstream.ok) {
      throw new Error(await extractGatewayError(upstream, options.providerLabel));
    }

    const data = (await upstream.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const reply = (
      data.content
        ?.filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('\n') || ''
    ).trim();
    if (!reply) {
      throw new Error(`${options.providerLabel} retornou uma resposta vazia.`);
    }
    return reply;
  }

  // Standard OpenAI-compatible gateway (/chat/completions)
  const basePayload = {
    model: cleanModel,
    messages: [
      { role: 'system', content: JARVIS_SYSTEM_INSTRUCTION },
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    ],
  };

  const sendGatewayRequest = (useMaxCompletionTokens: boolean) =>
    fetch(`${normalizedBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cleanKey}`,
      },
      body: JSON.stringify({
        ...basePayload,
        ...(typeof options.maxTokens === 'number'
          ? useMaxCompletionTokens
            ? { max_completion_tokens: options.maxTokens }
            : { max_tokens: options.maxTokens }
          : {}),
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    });

  let upstream = await sendGatewayRequest(false);

  if (!upstream.ok) {
    const errText = await extractGatewayError(upstream, options.providerLabel);
    if (
      upstream.status === 400 &&
      typeof options.maxTokens === 'number' &&
      /max_completion_tokens|max_tokens/i.test(errText)
    ) {
      upstream = await sendGatewayRequest(true);
      if (!upstream.ok) {
        throw new Error(
          await extractGatewayError(upstream, options.providerLabel),
        );
      }
    } else {
      throw new Error(errText);
    }
  }

  const data = (await upstream.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }> | null;
        reasoning_content?: string | null;
      };
    }>;
  };

  const rawContent = data.choices?.[0]?.message?.content;
  let reply = '';
  if (typeof rawContent === 'string') {
    reply = rawContent.trim();
  } else if (Array.isArray(rawContent)) {
    reply = rawContent
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();
  }
  if (!reply && data.choices?.[0]?.message?.reasoning_content) {
    reply = data.choices[0].message.reasoning_content.trim();
  }

  if (!reply) {
    throw new Error(`${options.providerLabel} retornou uma resposta vazia.`);
  }
  return reply;
}

async function fetchModelsFromEndpoint(
  baseUrl: string,
  apiKey: string,
  providerLabel: string,
): Promise<string[]> {
  const host = new URL(baseUrl).hostname.toLowerCase();
  const headers: Record<string, string> =
    host === 'api.anthropic.com'
      ? {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        }
      : {
          Authorization: `Bearer ${apiKey}`,
        };

  const upstream = await fetch(`${baseUrl}/models`, {
    method: 'GET',
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });

  if (!upstream.ok) {
    throw new Error(await extractGatewayError(upstream, providerLabel));
  }

  const parsed = (await upstream.json()) as
    | Array<{ id?: string; name?: string } | string>
    | {
        data?: Array<{ id?: string; name?: string } | string>;
        models?: Array<{ id?: string; name?: string } | string>;
      };

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.data)
      ? parsed.data
      : Array.isArray(parsed.models)
        ? parsed.models
        : [];

  return rawList
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item.id === 'string') return item.id.trim();
      if (item && typeof item.name === 'string') return item.name.trim();
      return '';
    })
    .filter(Boolean);
}

async function executeKiroRoutedChat(
  messages: IncomingMessage[],
  body: ChatRequestBody,
  maxTokens?: number,
): Promise<{ reply: string; model: string; routeNote: string }> {
  const latestUserPrompt =
    [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const routingMode: KiroRoutingMode =
    body.kiroRoutingMode === 'manual' ? 'manual' : 'auto';
  const decision = resolveKiroRoute(latestUserPrompt, {
    routingMode,
    manualModel: body.kiroModel || KIRO_DEFAULT_MODEL,
    codeModel: body.kiroCodeModel || KIRO_DEFAULT_CODE_MODEL,
    generalModel: body.kiroGeneralModel || KIRO_DEFAULT_GENERAL_MODEL,
  });

  const kiroUrl = (body.kiroBaseUrl || process.env.KIRO_BASE_URL || '').trim();
  const kiroKey = (body.kiroApiKey || process.env.KIRO_API_KEY || '').trim();

  // Primary Kiro IA path: send directly to the user's Kiro IA base URL when configured
  if (kiroUrl && kiroKey) {
    const reply = await callExternalGatewayChat(messages, {
      baseUrl: kiroUrl,
      apiKey: kiroKey,
      model: decision.model,
      providerLabel: 'Kiro IA',
      maxTokens,
    });
    return {
      reply,
      model: decision.model,
      routeNote: decision.reason,
    };
  }

  // Secondary Kiro IA routing mode: route dynamically to configured local integrations by model family
  const allowFallback = body.kiroFallbackToLocalProviders !== false;
  if (!allowFallback) {
    throw new Error(
      'Configure a URL base e a chave de API da Kiro IA em Configurações (ou habilite o roteamento para integrações locais).',
    );
  }

  const targetIntegration = inferDirectProviderForModel(decision.model);

  const customUrl = (
    body.customBaseUrl ||
    process.env.CUSTOM_AI_BASE_URL ||
    DEFAULT_CUSTOM_BASE_URL
  ).trim();
  const customKey = (
    body.customApiKey ||
    process.env.CUSTOM_AI_API_KEY ||
    ''
  ).trim();
  const openAiKey = (body.openaiApiKey || process.env.OPENAI_API_KEY || '').trim();
  const nvidiaKey = (body.nvidiaApiKey || process.env.NVIDIA_API_KEY || '').trim();

  if (targetIntegration === 'openai' && openAiKey) {
    const reply = await callOpenAiChat(
      messages,
      openAiKey,
      body.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL,
      decision.model,
      maxTokens,
    );
    return {
      reply,
      model: decision.model,
      routeNote: `Kiro IA · roteado para OpenAI (${decision.model})`,
    };
  }

  if (targetIntegration === 'nvidia' && nvidiaKey) {
    const reply = await callNvidiaChat(
      messages,
      nvidiaKey,
      body.nvidiaEndpoint || DEFAULT_NVIDIA_ENDPOINT,
      decision.model,
      maxTokens,
    );
    return {
      reply,
      model: decision.model,
      routeNote: `Kiro IA · roteado para NVIDIA NIM (${decision.model})`,
    };
  }

  if (targetIntegration === 'custom' && customUrl && customKey) {
    const reply = await callExternalGatewayChat(messages, {
      baseUrl: customUrl,
      apiKey: customKey,
      model: decision.model,
      providerLabel: 'URL Base (via Kiro IA)',
      maxTokens,
    });
    return {
      reply,
      model: decision.model,
      routeNote: `Kiro IA · roteado via URL Base (${decision.model})`,
    };
  }

  if (targetIntegration === 'gemini' && process.env.GEMINI_API_KEY) {
    const reply = await callGeminiChat(messages);
    return {
      reply,
      model: GEMINI_DEFAULT_MODEL,
      routeNote: `Kiro IA · roteado para Gemini (${GEMINI_DEFAULT_MODEL})`,
    };
  }

  // Cross-integration fallback if target model's native integration isn't configured
  if (customUrl && customKey) {
    const reply = await callExternalGatewayChat(messages, {
      baseUrl: customUrl,
      apiKey: customKey,
      model: decision.model,
      providerLabel: 'URL Base (via Kiro IA)',
      maxTokens,
    });
    return {
      reply,
      model: decision.model,
      routeNote: `Kiro IA · roteado via URL Base (${decision.model})`,
    };
  }

  if (openAiKey) {
    const fallbackOpenAi = OPENAI_DEFAULT_CHAT_MODEL;
    const reply = await callOpenAiChat(
      messages,
      openAiKey,
      body.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL,
      fallbackOpenAi,
      maxTokens,
    );
    return {
      reply,
      model: fallbackOpenAi,
      routeNote: `Kiro IA · fallback OpenAI (${fallbackOpenAi})`,
    };
  }

  if (nvidiaKey) {
    const reply = await callNvidiaChat(
      messages,
      nvidiaKey,
      body.nvidiaEndpoint || DEFAULT_NVIDIA_ENDPOINT,
      NVIDIA_PRIMARY_MODEL,
      maxTokens,
    );
    return {
      reply,
      model: NVIDIA_PRIMARY_MODEL,
      routeNote: `Kiro IA · fallback NVIDIA NIM (${NVIDIA_PRIMARY_MODEL})`,
    };
  }

  if (process.env.GEMINI_API_KEY) {
    const reply = await callGeminiChat(messages);
    return {
      reply,
      model: GEMINI_DEFAULT_MODEL,
      routeNote: `Kiro IA · fallback Gemini (${GEMINI_DEFAULT_MODEL})`,
    };
  }

  throw new Error(
    'Nenhuma integração ativa para o roteamento da Kiro IA. Informe a URL base e chave da Kiro IA (ou configure URL Base, OpenAI, NVIDIA ou Gemini).',
  );
}

const ALLOWED_IMAGE_SIZES = new Set([
  '1024x1024',
  '1536x1024',
  '1024x1536',
  '1792x1024',
  '1024x1792',
]);

const ALLOWED_VIDEO_SIZES = new Set([
  '1280x720',
  '720x1280',
  '1920x1080',
  '1080x1920',
]);

const ALLOWED_VIDEO_SECONDS = new Set(['4', '8', '12']);

function normalizeProvider(raw?: string): ApiProvider {
  if (
    raw === 'custom' ||
    raw === 'kiro' ||
    raw === 'nvidia' ||
    raw === 'openai' ||
    raw === 'gemini'
  ) {
    return raw;
  }
  return 'custom';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const authStatus = authStore.getStatus();
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      nvidiaServerKeyConfigured: Boolean(process.env.NVIDIA_API_KEY),
      openaiServerKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
      customServerConfigured: Boolean(process.env.CUSTOM_AI_API_KEY),
      customServerBaseUrlConfigured: true,
      defaultCustomBaseUrl: DEFAULT_CUSTOM_BASE_URL,
      kiroServerConfigured: Boolean(
        process.env.KIRO_BASE_URL && process.env.KIRO_API_KEY,
      ),
      primaryProvider: 'custom',
      primaryModel: CUSTOM_DEFAULT_MODEL,
      defaultModel: GEMINI_DEFAULT_MODEL,
      authConfigured: authStatus.configured,
    });
  });

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    res.json(authStore.getStatus());
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const body = (req.body || {}) as AuthCredentialsBody;
    const result = authStore.claimFirstRunCredentials(
      typeof body.email === 'string' ? body.email : '',
      typeof body.password === 'string' ? body.password : '',
    );

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      session: {
        email: result.session.email,
        name: result.session.name,
        token: result.session.token,
        loggedInAt: result.session.loggedInAt,
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as AuthCredentialsBody;
    const result = authStore.authenticate(
      typeof body.email === 'string' ? body.email : '',
      typeof body.password === 'string' ? body.password : '',
    );

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      session: {
        email: result.session.email,
        name: result.session.name,
        token: result.session.token,
        loggedInAt: result.session.loggedInAt,
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    authStore.revokeBearerToken(req.headers.authorization);
    res.json({ ok: true });
  });

  app.post('/api/models', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as FetchModelsBody;
    const provider = normalizeProvider(body.provider);

    try {
      let targetBaseUrl = '';
      let targetKey = '';
      let providerLabel = 'URL Base';

      if (provider === 'custom') {
        const rawUrl = (
          body.baseUrl ||
          process.env.CUSTOM_AI_BASE_URL ||
          DEFAULT_CUSTOM_BASE_URL
        ).trim();
        targetBaseUrl = await assertPublicExternalUrl(rawUrl);
        targetKey = (body.apiKey || process.env.CUSTOM_AI_API_KEY || '').trim();
        providerLabel = 'URL Base';
      } else if (provider === 'kiro') {
        const rawUrl = (body.baseUrl || process.env.KIRO_BASE_URL || '').trim();
        targetBaseUrl = await assertPublicExternalUrl(rawUrl);
        targetKey = (body.apiKey || process.env.KIRO_API_KEY || '').trim();
        providerLabel = 'Kiro IA';
      } else if (provider === 'openai') {
        const creds = resolveOpenAiCredentials(body.apiKey, body.baseUrl);
        targetBaseUrl = creds.baseUrl;
        targetKey = creds.key;
        providerLabel = 'OpenAI';
      } else if (provider === 'nvidia') {
        const endpointCheck = validateNvidiaEndpoint(
          body.baseUrl || DEFAULT_NVIDIA_ENDPOINT,
        );
        if (!endpointCheck.valid) {
          throw new Error(endpointCheck.error || 'Endpoint NVIDIA inválido.');
        }
        targetBaseUrl = endpointCheck.normalizedUrl
          .replace(/\/chat\/completions$/i, '')
          .replace(/\/+$/, '');
        targetKey = (body.apiKey || process.env.NVIDIA_API_KEY || '').trim();
        providerLabel = 'NVIDIA NIM';
      } else {
        res.json({
          models: [
            {
              id: GEMINI_DEFAULT_MODEL,
              label: GEMINI_DEFAULT_MODEL,
              family: 'Gemini',
              isCustom: false,
            },
          ],
          count: 1,
        });
        return;
      }

      if (!targetKey) {
        throw new Error(
          `Informe a chave de API de ${providerLabel} para buscar os modelos disponíveis.`,
        );
      }

      const rawIds = await fetchModelsFromEndpoint(
        targetBaseUrl,
        targetKey,
        providerLabel,
      );
      const models = normalizeFetchedModels(rawIds);

      res.json({
        models,
        count: models.length,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível buscar a lista de modelos no endpoint informado.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/test-connection', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as TestConnectionBody;
    const provider = normalizeProvider(body.provider);

    try {
      if (provider === 'custom') {
        const baseUrl = (
          body.customBaseUrl ||
          process.env.CUSTOM_AI_BASE_URL ||
          DEFAULT_CUSTOM_BASE_URL
        ).trim();
        const apiKey = (
          body.customApiKey ||
          process.env.CUSTOM_AI_API_KEY ||
          ''
        ).trim();
        const model = (body.customModel || CUSTOM_DEFAULT_MODEL).trim();

        await callExternalGatewayChat(
          [{ role: 'user', content: 'Responda apenas OK.' }],
          {
            baseUrl,
            apiKey,
            model,
            providerLabel: 'URL Base',
            maxTokens: 16,
          },
        );

        res.json({
          ok: true,
          message: `Conexão OK — URL Base (${model}) verificado.`,
          provider: 'custom',
          model,
        });
        return;
      }

      if (provider === 'kiro') {
        const result = await executeKiroRoutedChat(
          [{ role: 'user', content: 'Responda apenas OK.' }],
          body,
          16,
        );
        res.json({
          ok: true,
          message: `Conexão OK — ${result.routeNote}.`,
          provider: 'kiro',
          model: result.model,
        });
        return;
      }

      if (provider === 'gemini') {
        const ai = createGeminiClient();
        const response = await withTransientRetry(() =>
          ai.models.generateContent({
            model: GEMINI_DEFAULT_MODEL,
            contents: 'Responda apenas: OK',
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        );
        if (!response.text) {
          throw new Error('Sem resposta do servidor Gemini.');
        }
        res.json({
          ok: true,
          message: 'Conexão OK — Gemini pronto para conversação.',
          provider: 'gemini',
          model: GEMINI_DEFAULT_MODEL,
        });
        return;
      }

      if (provider === 'openai') {
        const baseUrl = body.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL;
        const model = (body.openaiModel || OPENAI_DEFAULT_CHAT_MODEL).trim();
        const apiKey = (body.openaiApiKey || '').trim();

        await callOpenAiChat(
          [{ role: 'user', content: 'Responda apenas OK.' }],
          apiKey,
          baseUrl,
          model,
          16,
        );

        res.json({
          ok: true,
          message: `Conexão OK — OpenAI (${model}) verificado.`,
          provider: 'openai',
          model,
        });
        return;
      }

      const endpoint = body.nvidiaEndpoint || DEFAULT_NVIDIA_ENDPOINT;
      const model = (body.nvidiaModel || NVIDIA_PRIMARY_MODEL).trim();
      const apiKey = (body.nvidiaApiKey || '').trim();

      await callNvidiaChat(
        [{ role: 'user', content: 'Responda apenas OK.' }],
        apiKey,
        endpoint,
        model,
        8,
      );

      res.json({
        ok: true,
        message: `Conexão OK — NVIDIA NIM (${model}) verificado.`,
        provider: 'nvidia',
        model,
      });
    } catch (error) {
      const message =
        provider === 'gemini'
          ? formatUpstreamError(error)
          : error instanceof Error
            ? error.message
            : 'Erro inesperado ao testar conexão.';
      res.status(400).json({
        ok: false,
        message,
        provider,
        model:
          provider === 'custom'
            ? (body.customModel || CUSTOM_DEFAULT_MODEL).trim()
            : provider === 'kiro'
              ? (body.kiroModel || KIRO_DEFAULT_MODEL).trim()
              : provider === 'gemini'
                ? GEMINI_DEFAULT_MODEL
                : provider === 'openai'
                  ? (body.openaiModel || OPENAI_DEFAULT_CHAT_MODEL).trim()
                  : (body.nvidiaModel || NVIDIA_PRIMARY_MODEL).trim(),
      });
    }
  });

  app.post('/api/chat', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as ChatRequestBody;
    const provider = normalizeProvider(body.provider);
    const messages = sanitizeMessages(body.messages);

    if (messages.length === 0) {
      res.status(400).json({
        error: 'Envie ao menos uma mensagem válida para o assistente.',
      });
      return;
    }

    try {
      if (provider === 'custom') {
        const baseUrl = (
          body.customBaseUrl ||
          process.env.CUSTOM_AI_BASE_URL ||
          DEFAULT_CUSTOM_BASE_URL
        ).trim();
        const apiKey = (
          body.customApiKey ||
          process.env.CUSTOM_AI_API_KEY ||
          ''
        ).trim();
        const model = (body.customModel || CUSTOM_DEFAULT_MODEL).trim();
        const reply = await callExternalGatewayChat(messages, {
          baseUrl,
          apiKey,
          model,
          providerLabel: 'URL Base',
        });
        res.json({
          reply,
          provider: 'custom',
          model,
        });
        return;
      }

      if (provider === 'kiro') {
        const result = await executeKiroRoutedChat(messages, body);
        res.json({
          reply: result.reply,
          provider: 'kiro',
          model: result.model,
          routeNote: result.routeNote,
        });
        return;
      }

      if (provider === 'gemini') {
        const reply = await callGeminiChat(messages);
        res.json({
          reply,
          provider: 'gemini',
          model: GEMINI_DEFAULT_MODEL,
        });
        return;
      }

      if (provider === 'openai') {
        const baseUrl = body.openaiBaseUrl || DEFAULT_OPENAI_BASE_URL;
        const model = (body.openaiModel || OPENAI_DEFAULT_CHAT_MODEL).trim();
        const apiKey = (body.openaiApiKey || '').trim();
        const reply = await callOpenAiChat(messages, apiKey, baseUrl, model);
        res.json({
          reply,
          provider: 'openai',
          model,
        });
        return;
      }

      const endpoint = body.nvidiaEndpoint || DEFAULT_NVIDIA_ENDPOINT;
      const model = (body.nvidiaModel || NVIDIA_PRIMARY_MODEL).trim();
      const apiKey = (body.nvidiaApiKey || '').trim();
      const reply = await callNvidiaChat(messages, apiKey, endpoint, model);
      res.json({
        reply,
        provider: 'nvidia',
        model,
      });
    } catch (error) {
      const message =
        provider === 'gemini'
          ? formatUpstreamError(error)
          : error instanceof Error
            ? error.message
            : 'Não foi possível obter resposta da IA.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/openai/images', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as OpenAiImageRequestBody;
    const prompt = (body.prompt || '').trim();
    if (!prompt || prompt.length > 4000) {
      res.status(400).json({
        error: 'Descreva a imagem desejada (entre 1 e 4000 caracteres).',
      });
      return;
    }

    const model = (body.model || OPENAI_DEFAULT_IMAGE_MODEL).trim();
    const size = ALLOWED_IMAGE_SIZES.has(body.size || '')
      ? (body.size as string)
      : '1024x1024';

    try {
      const creds = resolveOpenAiCredentials(
        body.openaiApiKey,
        body.openaiBaseUrl,
      );

      const upstream = await fetch(`${creds.baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.key}`,
        },
        body: JSON.stringify({
          model,
          prompt,
          n: 1,
          size,
        }),
        signal: AbortSignal.timeout(60000),
      });

      if (!upstream.ok) {
        throw new Error(await extractOpenAiError(upstream));
      }

      const data = (await upstream.json()) as {
        data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
      };

      const item = data.data?.[0];
      const imageUrl = item?.b64_json
        ? `data:image/png;base64,${item.b64_json}`
        : item?.url && /^https:\/\//i.test(item.url)
          ? item.url
          : '';

      if (!imageUrl) {
        throw new Error('A API OpenAI não retornou dados de imagem válidos.');
      }

      res.json({
        imageUrl,
        model,
        size,
        revisedPrompt: item?.revised_prompt || prompt,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro ao gerar imagem na OpenAI.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/openai/videos', requireAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as OpenAiVideoCreateBody;
    const prompt = (body.prompt || '').trim();
    if (!prompt || prompt.length > 4000) {
      res.status(400).json({
        error: 'Descreva o vídeo desejado (entre 1 e 4000 caracteres).',
      });
      return;
    }

    const model = (body.model || OPENAI_DEFAULT_VIDEO_MODEL).trim();
    const size = ALLOWED_VIDEO_SIZES.has(body.size || '')
      ? (body.size as string)
      : '1280x720';
    const seconds = ALLOWED_VIDEO_SECONDS.has(body.seconds || '')
      ? (body.seconds as string)
      : '4';

    try {
      const creds = resolveOpenAiCredentials(
        body.openaiApiKey,
        body.openaiBaseUrl,
      );

      const upstream = await fetch(`${creds.baseUrl}/videos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.key}`,
        },
        body: JSON.stringify({
          model,
          prompt,
          size,
          seconds,
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!upstream.ok) {
        throw new Error(await extractOpenAiError(upstream));
      }

      const data = (await upstream.json()) as {
        id?: string;
        status?: string;
        progress?: number;
        model?: string;
      };

      if (!data.id || !validateOpenAiVideoId(data.id)) {
        throw new Error('A OpenAI não retornou um identificador de vídeo válido.');
      }

      res.status(201).json({
        id: data.id,
        status: data.status || 'queued',
        progress: typeof data.progress === 'number' ? data.progress : 0,
        model: data.model || model,
        size,
        seconds,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Erro ao iniciar geração de vídeo na OpenAI.';
      res.status(502).json({ error: message });
    }
  });

  app.post(
    '/api/openai/videos/:videoId/status',
    requireAuth,
    async (req: Request, res: Response) => {
      const rawId = req.params.videoId;
      const videoId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!videoId || !validateOpenAiVideoId(videoId)) {
        res.status(400).json({ error: 'Identificador de vídeo inválido.' });
        return;
      }

      const body = (req.body || {}) as OpenAiVideoAccessBody;
      try {
        const creds = resolveOpenAiCredentials(
          body.openaiApiKey,
          body.openaiBaseUrl,
        );

        const upstream = await fetch(
          `${creds.baseUrl}/videos/${encodeURIComponent(videoId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${creds.key}`,
            },
            signal: AbortSignal.timeout(20000),
          },
        );

        if (!upstream.ok) {
          throw new Error(await extractOpenAiError(upstream));
        }

        const data = (await upstream.json()) as {
          id?: string;
          status?: string;
          progress?: number;
          error?: { message?: string } | string | null;
        };

        const errorText =
          typeof data.error === 'string'
            ? data.error
            : data.error?.message || undefined;

        res.json({
          id: data.id || videoId,
          status: data.status || 'in_progress',
          progress: typeof data.progress === 'number' ? data.progress : undefined,
          error: errorText,
        });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Erro ao consultar status do vídeo na OpenAI.';
        res.status(502).json({ error: message });
      }
    },
  );

  app.post(
    '/api/openai/videos/:videoId/content',
    requireAuth,
    async (req: Request, res: Response) => {
      const rawId = req.params.videoId;
      const videoId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!videoId || !validateOpenAiVideoId(videoId)) {
        res.status(400).json({ error: 'Identificador de vídeo inválido.' });
        return;
      }

      const body = (req.body || {}) as OpenAiVideoAccessBody;
      try {
        const creds = resolveOpenAiCredentials(
          body.openaiApiKey,
          body.openaiBaseUrl,
        );

        const upstream = await fetch(
          `${creds.baseUrl}/videos/${encodeURIComponent(videoId)}/content`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${creds.key}`,
            },
            signal: AbortSignal.timeout(60000),
          },
        );

        if (!upstream.ok) {
          throw new Error(await extractOpenAiError(upstream));
        }

        const buffer = Buffer.from(await upstream.arrayBuffer());
        res.setHeader(
          'Content-Type',
          upstream.headers.get('content-type') || 'video/mp4',
        );
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(buffer);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Erro ao baixar vídeo gerado pela OpenAI.';
        res.status(502).json({ error: message });
      }
    },
  );

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JARVIS server:', err);
  process.exit(1);
});
