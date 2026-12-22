import type {
  ApiProvider,
  AssistantSettings,
  ChatMessage,
  ConnectionTestResult,
  ModelCatalogEntry,
  UserSession,
} from '../types/jarvis';
import { resolveActiveModel } from '../utils/jarvisLogic';

export interface AuthStatusResponse {
  configured: boolean;
  adminEmail: string;
  source: 'env' | 'claimed' | 'unclaimed';
}

export interface SendChatResponse {
  reply: string;
  provider: ApiProvider;
  model: string;
  routeNote?: string;
}

export interface FetchModelsResponse {
  models: ModelCatalogEntry[];
  count: number;
}

export interface GenerateImageResponse {
  imageUrl: string;
  model: string;
  size: string;
  revisedPrompt: string;
}

export interface CreateVideoResponse {
  id: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  progress?: number;
  model: string;
  size: string;
  seconds: string;
}

export interface VideoStatusResponse {
  id: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  progress?: number;
  error?: string;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const response = await fetch('/api/auth/status');
  if (!response.ok) {
    throw new Error('Não foi possível consultar o status de autenticação.');
  }
  return (await response.json()) as AuthStatusResponse;
}

export async function setupAdminCredentials(
  email: string,
  password: string,
): Promise<UserSession> {
  const response = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    session?: UserSession;
    error?: string;
  };

  if (!response.ok || !payload.session) {
    throw new Error(
      payload.error || 'Não foi possível concluir a configuração de acesso.',
    );
  }
  return payload.session;
}

export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<UserSession> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    session?: UserSession;
    error?: string;
  };

  if (!response.ok || !payload.session) {
    throw new Error(payload.error || 'E-mail ou senha inválidos.');
  }
  return payload.session;
}

export async function logoutSession(authToken: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
    },
  }).catch(() => {
    // Best-effort server revocation
  });
}

function buildProviderPayload(settings: AssistantSettings) {
  const activeModel = resolveActiveModel(settings);
  if (settings.provider === 'custom') {
    return {
      provider: settings.provider,
      customBaseUrl: settings.customBaseUrl,
      customApiKey: settings.customApiKey,
      customModel: settings.customModel,
    };
  }
  if (settings.provider === 'kiro') {
    return {
      provider: settings.provider,
      kiroBaseUrl: settings.kiroBaseUrl,
      kiroApiKey: settings.kiroApiKey,
      kiroModel: settings.kiroModel,
      kiroRoutingMode: settings.kiroRoutingMode,
      kiroCodeModel: settings.kiroCodeModel,
      kiroGeneralModel: settings.kiroGeneralModel,
      kiroFallbackToLocalProviders: settings.kiroFallbackToLocalProviders,
      // Pass local integration credentials only when Kiro local routing fallback is enabled
      ...(settings.kiroFallbackToLocalProviders
        ? {
            customBaseUrl: settings.customBaseUrl,
            customApiKey: settings.customApiKey,
            openaiApiKey: settings.openaiApiKey,
            openaiBaseUrl: settings.openaiBaseUrl,
            nvidiaApiKey: settings.nvidiaApiKey,
            nvidiaEndpoint: settings.nvidiaEndpoint,
          }
        : {}),
    };
  }
  if (settings.provider === 'nvidia') {
    return {
      provider: settings.provider,
      nvidiaApiKey: settings.nvidiaApiKey,
      nvidiaEndpoint: settings.nvidiaEndpoint,
      nvidiaModel: activeModel,
    };
  }
  if (settings.provider === 'openai') {
    return {
      provider: settings.provider,
      openaiApiKey: settings.openaiApiKey,
      openaiBaseUrl: settings.openaiBaseUrl,
      openaiModel: activeModel,
    };
  }
  return {
    provider: settings.provider,
  };
}

export async function sendChatMessage(
  history: ChatMessage[],
  settings: AssistantSettings,
  authToken: string,
): Promise<SendChatResponse> {
  const activeModel = resolveActiveModel(settings);

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      ...buildProviderPayload(settings),
      messages: history.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    reply?: string;
    provider?: ApiProvider;
    model?: string;
    routeNote?: string;
    error?: string;
  };

  if (!response.ok || !payload.reply) {
    throw new Error(
      payload.error ||
        `Falha ao comunicar com o servidor (HTTP ${response.status}).`,
    );
  }

  return {
    reply: payload.reply,
    provider: payload.provider || settings.provider,
    model: payload.model || activeModel,
    routeNote: payload.routeNote,
  };
}

export async function testApiConnection(
  settings: AssistantSettings,
  authToken: string,
): Promise<ConnectionTestResult> {
  const activeModel = resolveActiveModel(settings);

  const response = await fetch('/api/test-connection', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(buildProviderPayload(settings)),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<ConnectionTestResult> & {
    error?: string;
  };

  return {
    ok: Boolean(response.ok && payload.ok),
    message:
      payload.message ||
      payload.error ||
      (response.ok
        ? 'Conexão OK.'
        : 'Erro na chave ou no modelo configurado.'),
    provider: payload.provider || settings.provider,
    model: payload.model || activeModel,
  };
}

export async function fetchProviderModels(
  params: {
    provider: ApiProvider;
    baseUrl?: string;
    apiKey?: string;
  },
  authToken: string,
): Promise<FetchModelsResponse> {
  const response = await fetch('/api/models', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      provider: params.provider,
      baseUrl: params.baseUrl,
      apiKey: params.apiKey,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<FetchModelsResponse> & {
    error?: string;
  };

  if (!response.ok || !Array.isArray(payload.models)) {
    throw new Error(
      payload.error ||
        `Não foi possível buscar os modelos disponíveis (HTTP ${response.status}).`,
    );
  }

  return {
    models: payload.models,
    count: payload.count ?? payload.models.length,
  };
}

export async function generateOpenAiImage(
  params: {
    prompt: string;
    size: string;
    model?: string;
  },
  settings: AssistantSettings,
  authToken: string,
): Promise<GenerateImageResponse> {
  const response = await fetch('/api/openai/images', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      prompt: params.prompt,
      size: params.size,
      model: params.model || settings.openaiImageModel,
      openaiApiKey: settings.openaiApiKey,
      openaiBaseUrl: settings.openaiBaseUrl,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<GenerateImageResponse> & {
    error?: string;
  };

  if (!response.ok || !payload.imageUrl) {
    throw new Error(
      payload.error ||
        `Não foi possível gerar a imagem (HTTP ${response.status}).`,
    );
  }

  return {
    imageUrl: payload.imageUrl,
    model: payload.model || params.model || settings.openaiImageModel,
    size: payload.size || params.size,
    revisedPrompt: payload.revisedPrompt || params.prompt,
  };
}

export async function createOpenAiVideoJob(
  params: {
    prompt: string;
    size: string;
    seconds: string;
    model?: string;
  },
  settings: AssistantSettings,
  authToken: string,
): Promise<CreateVideoResponse> {
  const response = await fetch('/api/openai/videos', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      prompt: params.prompt,
      size: params.size,
      seconds: params.seconds,
      model: params.model || settings.openaiVideoModel,
      openaiApiKey: settings.openaiApiKey,
      openaiBaseUrl: settings.openaiBaseUrl,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<CreateVideoResponse> & {
    error?: string;
  };

  if (!response.ok || !payload.id) {
    throw new Error(
      payload.error ||
        `Não foi possível iniciar a geração de vídeo (HTTP ${response.status}).`,
    );
  }

  return {
    id: payload.id,
    status: payload.status || 'queued',
    progress: payload.progress,
    model: payload.model || params.model || settings.openaiVideoModel,
    size: payload.size || params.size,
    seconds: payload.seconds || params.seconds,
  };
}

export async function fetchOpenAiVideoStatus(
  videoId: string,
  settings: AssistantSettings,
  authToken: string,
): Promise<VideoStatusResponse> {
  const response = await fetch(
    `/api/openai/videos/${encodeURIComponent(videoId)}/status`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        openaiApiKey: settings.openaiApiKey,
        openaiBaseUrl: settings.openaiBaseUrl,
      }),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as Partial<VideoStatusResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error ||
        `Erro ao consultar status do vídeo (HTTP ${response.status}).`,
    );
  }

  return {
    id: payload.id || videoId,
    status: payload.status || 'in_progress',
    progress: payload.progress,
    error: payload.error,
  };
}

export async function downloadOpenAiVideoBlobUrl(
  videoId: string,
  settings: AssistantSettings,
  authToken: string,
): Promise<string> {
  const response = await fetch(
    `/api/openai/videos/${encodeURIComponent(videoId)}/content`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        openaiApiKey: settings.openaiApiKey,
        openaiBaseUrl: settings.openaiBaseUrl,
      }),
    },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      payload.error ||
        `Erro ao baixar o vídeo gerado (HTTP ${response.status}).`,
    );
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
