import type {
  ApiProvider,
  AssistantSettings,
  BrainState,
  ChatMessage,
  KiroRoutingMode,
  ModelCatalogEntry,
  UserSession,
} from '../types/jarvis';

export const STORAGE_KEYS = {
  SESSION: 'jarvis_user_session_v1',
  SETTINGS: 'jarvis_settings_v3',
  MESSAGES: 'jarvis_chat_history_v1',
} as const;

export const DEFAULT_CUSTOM_BASE_URL = 'https://token-shop.online/v1';
export const CUSTOM_DEFAULT_MODEL = 'anthropic/claude-sonnet-4';
export const KIRO_DEFAULT_MODEL = 'claude-sonnet-4';
export const KIRO_DEFAULT_CODE_MODEL = 'claude-sonnet-4';
export const KIRO_DEFAULT_GENERAL_MODEL = 'gpt-4o';

export const NVIDIA_PRIMARY_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';

export const GEMINI_DEFAULT_MODEL = 'gemini-4-hydrogen';

export const DEFAULT_NVIDIA_ENDPOINT =
  'https://integrate.api.nvidia.com/v1/chat/completions';

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1';

export const OPENAI_DEFAULT_CHAT_MODEL = 'gpt-4.1';
export const OPENAI_DEFAULT_IMAGE_MODEL = 'gpt-image-1';
export const OPENAI_DEFAULT_VIDEO_MODEL = 'sora-2';

export const CUSTOM_GATEWAY_PRESET_MODELS: ModelCatalogEntry[] = [
  {
    id: 'claude-sonnet-4',
    label: 'Claude Sonnet 4',
    family: 'Claude',
  },
  {
    id: 'claude-sonnet-4-20250514',
    label: 'Claude Sonnet 4 (20250514)',
    family: 'Claude',
  },
  {
    id: 'anthropic/claude-sonnet-4',
    label: 'Claude Sonnet 4 (anthropic/)',
    family: 'Claude',
  },
  {
    id: 'anthropic/claude-3.7-sonnet',
    label: 'Claude 3.7 Sonnet',
    family: 'Claude',
  },
  {
    id: 'claude-3-5-sonnet-20241022',
    label: 'Claude 3.5 Sonnet',
    family: 'Claude',
  },
  {
    id: 'gpt-4.1',
    label: 'ChatGPT · GPT-4.1',
    family: 'ChatGPT',
  },
  {
    id: 'gpt-4o',
    label: 'ChatGPT · GPT-4o',
    family: 'ChatGPT',
  },
  {
    id: 'gpt-4o-mini',
    label: 'ChatGPT · GPT-4o Mini',
    family: 'ChatGPT',
  },
  {
    id: 'openai/gpt-4.1',
    label: 'ChatGPT · GPT-4.1 (openai/)',
    family: 'ChatGPT',
  },
  {
    id: 'openai/gpt-4o',
    label: 'ChatGPT · GPT-4o (openai/)',
    family: 'ChatGPT',
  },
  {
    id: 'google/gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    family: 'Gemini',
  },
  {
    id: 'google/gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    family: 'Gemini',
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    label: 'NVIDIA Nemotron 3.5 Super VL 120B',
    family: 'NVIDIA',
  },
  {
    id: 'deepseek/deepseek-r1',
    label: 'DeepSeek R1',
    family: 'DeepSeek',
  },
];

export const KIRO_PRESET_MODELS: ModelCatalogEntry[] = [
  {
    id: 'claude-sonnet-4',
    label: 'Kiro · Claude Sonnet 4',
    family: 'Claude',
  },
  {
    id: 'claude-3.7-sonnet',
    label: 'Kiro · Claude 3.7 Sonnet',
    family: 'Claude',
  },
  {
    id: 'claude-3.5-sonnet',
    label: 'Kiro · Claude 3.5 Sonnet',
    family: 'Claude',
  },
  {
    id: 'gpt-4.1',
    label: 'Kiro · ChatGPT GPT-4.1',
    family: 'ChatGPT',
  },
  {
    id: 'gpt-4o',
    label: 'Kiro · ChatGPT GPT-4o',
    family: 'ChatGPT',
  },
  {
    id: 'gemini-2.5-pro',
    label: 'Kiro · Gemini 2.5 Pro',
    family: 'Gemini',
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    label: 'Kiro · NVIDIA Nemotron 3.5 Super',
    family: 'NVIDIA',
  },
];

export const NVIDIA_PRESET_MODELS = [
  {
    id: NVIDIA_PRIMARY_MODEL,
    label: 'NVIDIA Nemotron 3.5 Super VL 120B A12B',
  },
  {
    id: 'nvidia/nemotron-3-super-120b-a12b',
    label: 'NVIDIA Nemotron 3 Super 120B A12B',
  },
  {
    id: 'nvidia/llama-3.1-nemotron-70b-instruct',
    label: 'NVIDIA Nemotron 70B Instruct',
  },
  {
    id: 'meta/llama-3.3-70b-instruct',
    label: 'Meta Llama 3.3 70B Instruct',
  },
  {
    id: 'deepseek-ai/deepseek-r1',
    label: 'DeepSeek R1 (NIM)',
  },
  {
    id: 'custom',
    label: 'Modelo personalizado...',
  },
] as const;

export const OPENAI_CHAT_MODELS = [
  { id: 'gpt-4.1', label: 'GPT-4.1' },
  { id: 'gpt-4o', label: 'GPT-4o' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
  { id: 'o3-mini', label: 'o3-mini (Raciocínio)' },
  { id: 'custom', label: 'Modelo personalizado...' },
] as const;

export const OPENAI_IMAGE_MODELS = [
  { id: 'gpt-image-1', label: 'GPT Image 1' },
  { id: 'gpt-image-2.6-flare', label: 'GPT Image 2.6 Flare' },
  { id: 'dall-e-3', label: 'DALL-E 3' },
] as const;

export const OPENAI_VIDEO_MODELS = [
  { id: 'sora-2', label: 'Sora 2' },
  { id: 'sora-2-pro', label: 'Sora 2 Pro' },
] as const;

export const DEFAULT_SETTINGS: AssistantSettings = {
  provider: 'custom',
  customBaseUrl: DEFAULT_CUSTOM_BASE_URL,
  customApiKey: '',
  customModel: CUSTOM_DEFAULT_MODEL,
  customModelsList: [],
  kiroBaseUrl: '',
  kiroApiKey: '',
  kiroModel: KIRO_DEFAULT_MODEL,
  kiroRoutingMode: 'auto',
  kiroCodeModel: KIRO_DEFAULT_CODE_MODEL,
  kiroGeneralModel: KIRO_DEFAULT_GENERAL_MODEL,
  kiroFallbackToLocalProviders: true,
  kiroModelsList: [],
  nvidiaApiKey: '',
  nvidiaEndpoint: DEFAULT_NVIDIA_ENDPOINT,
  nvidiaModel: NVIDIA_PRIMARY_MODEL,
  customNvidiaModel: '',
  openaiApiKey: '',
  openaiBaseUrl: DEFAULT_OPENAI_BASE_URL,
  openaiModel: OPENAI_DEFAULT_CHAT_MODEL,
  customOpenaiModel: '',
  openaiImageModel: OPENAI_DEFAULT_IMAGE_MODEL,
  openaiVideoModel: OPENAI_DEFAULT_VIDEO_MODEL,
  userDisplayName: '',
  proactiveGreeting: true,
  autoSpeak: true,
  voiceRate: 1.05,
  language: 'pt-BR',
};

export interface LoginValidationResult {
  valid: boolean;
  emailError: string | null;
  passwordError: string | null;
}

export function validateLoginCredentials(
  email: string,
  password: string,
): LoginValidationResult {
  const trimmedEmail = email.trim();
  const trimmedPassword = password.trim();

  let emailError: string | null = null;
  let passwordError: string | null = null;

  if (!trimmedEmail) {
    emailError = 'Informe seu e-mail para continuar.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    emailError = 'Digite um endereço de e-mail válido.';
  }

  if (!trimmedPassword) {
    passwordError = 'Informe sua senha de acesso.';
  } else if (trimmedPassword.length < 4) {
    passwordError = 'A senha deve conter pelo menos 4 caracteres.';
  }

  return {
    valid: !emailError && !passwordError,
    emailError,
    passwordError,
  };
}

export function deriveUserNameFromEmail(email: string): string {
  const local = email.trim().split('@')[0] || 'Operador';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'Operador';
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function createSimulatedSession(email: string): UserSession {
  const normalizedEmail = email.trim().toLowerCase();
  const randomSuffix = Math.random().toString(36).slice(2, 10);
  return {
    email: normalizedEmail,
    name: deriveUserNameFromEmail(normalizedEmail),
    token: `jarvis_proto_${Date.now().toString(36)}_${randomSuffix}`,
    loggedInAt: new Date().toISOString(),
  };
}

export interface EndpointValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

const ALLOWED_NVIDIA_HOSTS = new Set([
  'integrate.api.nvidia.com',
  'api.nvcf.nvidia.com',
  'ai.api.nvidia.com',
]);

const PRIVATE_OR_LOOPBACK_HOST_PATTERN =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\]|::1|172\.(1[6-9]|2\d|3[0-1])\.)/i;

export function validateNvidiaEndpoint(rawUrl: string): EndpointValidationResult {
  const trimmed = (rawUrl || '').trim() || DEFAULT_NVIDIA_ENDPOINT;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'URL do endpoint inválida. Use uma URL HTTPS válida da NVIDIA.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'O endpoint deve utilizar protocolo HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_LOOPBACK_HOST_PATTERN.test(host)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Endereços locais ou privados não são permitidos como endpoint.',
    };
  }

  const isAllowedNvidiaDomain =
    ALLOWED_NVIDIA_HOSTS.has(host) || host.endsWith('.api.nvidia.com');

  if (!isAllowedNvidiaDomain) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error:
        'Endpoint restrito a domínios oficiais NVIDIA NIM (*.api.nvidia.com).',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

export function validateOpenAiBaseUrl(rawUrl: string): EndpointValidationResult {
  const trimmed = (rawUrl || '').trim() || DEFAULT_OPENAI_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'URL base da OpenAI inválida. Use https://api.openai.com/v1.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'A URL da OpenAI deve utilizar protocolo HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_OR_LOOPBACK_HOST_PATTERN.test(host)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Endereços locais ou privados não são permitidos.',
    };
  }

  if (host !== 'api.openai.com') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Endpoint restrito ao domínio oficial da OpenAI (api.openai.com).',
    };
  }

  const cleanNormalized = parsed.toString().replace(/\/+$/, '');
  return {
    valid: true,
    normalizedUrl: cleanNormalized,
  };
}

export function validateOpenAiVideoId(videoId: string): boolean {
  return /^[a-zA-Z0-9_-]{4,128}$/.test(videoId);
}

const IPV4_LITERAL_REGEX = /^\d{1,3}(\.\d{1,3}){3}$/;
const INTERNAL_HOST_SUFFIX_REGEX =
  /(\.local|\.localhost|\.internal|\.home\.arpa|\.lan)$/i;

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(ip.slice(7));
  }

  if (IPV4_LITERAL_REGEX.test(ip)) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  // IPv6 loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (ip.includes(':')) {
    if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1') return true;
    if (/^(fc|fd|fe[89ab]|ff)/i.test(ip)) return true;
    return false;
  }

  return true;
}

/**
 * Validates a user-supplied HTTPS AI gateway base URL (custom gateway or Kiro IA).
 * Blocks non-HTTPS schemes, embedded credentials, IP literals, loopback, and private/metadata hosts.
 */
export function validateExternalAiBaseUrl(
  rawUrl: string,
): EndpointValidationResult {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Informe uma URL base HTTPS válida (ex: https://api.seu-provedor.com/v1).',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'URL base inválida. Informe uma URL completa começando com https://.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'A URL base deve utilizar protocolo HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error: 'Não inclua credenciais diretamente na URL base.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    !host.includes('.') ||
    host === 'localhost' ||
    host === 'metadata' ||
    host === 'metadata.google.internal' ||
    PRIVATE_OR_LOOPBACK_HOST_PATTERN.test(host) ||
    INTERNAL_HOST_SUFFIX_REGEX.test(host) ||
    IPV4_LITERAL_REGEX.test(host) ||
    host.includes(':')
  ) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      error:
        'A URL base deve apontar para um domínio público HTTPS válido (endereços locais, privados ou IPs diretos não são permitidos).',
    };
  }

  // Strip trailing /chat/completions or /models if user pasted a full endpoint path
  const normalizedPath = parsed.pathname
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/models$/i, '');

  const finalPath =
    host === 'token-shop.online' && !normalizedPath ? '/v1' : normalizedPath;

  const normalizedUrl = `${parsed.origin}${finalPath}`;
  return {
    valid: true,
    normalizedUrl,
  };
}

export function inferModelFamily(
  modelId: string,
): NonNullable<ModelCatalogEntry['family']> {
  const lower = modelId.toLowerCase();
  if (lower.includes('claude') || lower.includes('anthropic')) return 'Claude';
  if (
    lower.includes('gpt') ||
    lower.includes('chatgpt') ||
    lower.includes('openai') ||
    /^o[134](-|$)/.test(lower)
  ) {
    return 'ChatGPT';
  }
  if (lower.includes('gemini') || lower.includes('google/')) return 'Gemini';
  if (lower.includes('nvidia') || lower.includes('nemotron')) return 'NVIDIA';
  if (lower.includes('deepseek')) return 'DeepSeek';
  return 'Outro';
}

const FAMILY_SORT_ORDER: Record<NonNullable<ModelCatalogEntry['family']>, number> = {
  Claude: 0,
  ChatGPT: 1,
  Gemini: 2,
  NVIDIA: 3,
  DeepSeek: 4,
  Outro: 5,
};

export function normalizeFetchedModels(
  rawModelIds: string[],
  manualEntries: ModelCatalogEntry[] = [],
): ModelCatalogEntry[] {
  const map = new Map<string, ModelCatalogEntry>();

  for (const entry of manualEntries) {
    const cleanId = (entry.id || '').trim();
    if (!cleanId) continue;
    map.set(cleanId, {
      id: cleanId,
      label: (entry.label || cleanId).trim(),
      family: entry.family || inferModelFamily(cleanId),
      isCustom: Boolean(entry.isCustom),
    });
  }

  for (const rawId of rawModelIds) {
    const cleanId = (rawId || '').trim();
    if (!cleanId || cleanId.length > 160) continue;
    if (!map.has(cleanId)) {
      const family = inferModelFamily(cleanId);
      map.set(cleanId, {
        id: cleanId,
        label: cleanId,
        family,
        isCustom: false,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const famA = FAMILY_SORT_ORDER[a.family || 'Outro'];
      const famB = FAMILY_SORT_ORDER[b.family || 'Outro'];
      if (famA !== famB) return famA - famB;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 200);
}

const FAMILY_ORDER: Array<NonNullable<ModelCatalogEntry['family']>> = [
  'Claude',
  'ChatGPT',
  'Gemini',
  'NVIDIA',
  'DeepSeek',
  'Outro',
];

export function groupModelsByFamily(models: ModelCatalogEntry[]): Array<{
  family: NonNullable<ModelCatalogEntry['family']>;
  items: ModelCatalogEntry[];
}> {
  const groups = new Map<
    NonNullable<ModelCatalogEntry['family']>,
    ModelCatalogEntry[]
  >();
  for (const family of FAMILY_ORDER) {
    groups.set(family, []);
  }
  for (const m of models) {
    const fam = m.family || inferModelFamily(m.id);
    groups.get(fam)?.push(m);
  }
  return FAMILY_ORDER.map((family) => ({
    family,
    items: groups.get(family) || [],
  })).filter((g) => g.items.length > 0);
}

export function getProviderDisplayLabel(
  provider: ApiProvider,
  customBaseUrl?: string,
): string {
  if (provider === 'custom') {
    const url = (customBaseUrl || DEFAULT_CUSTOM_BASE_URL).toLowerCase();
    return url.includes('token-shop.online') ? 'Token Shop' : 'URL Base';
  }
  if (provider === 'kiro') return 'Kiro IA';
  if (provider === 'gemini') return 'Gemini';
  if (provider === 'openai') return 'OpenAI';
  return 'NVIDIA NIM';
}

export function mergeModelCatalog(
  presets: ModelCatalogEntry[],
  saved: ModelCatalogEntry[],
): ModelCatalogEntry[] {
  const map = new Map<string, ModelCatalogEntry>();
  for (const entry of saved) {
    const cleanId = (entry.id || '').trim();
    if (!cleanId) continue;
    map.set(cleanId, {
      id: cleanId,
      label: (entry.label || cleanId).trim(),
      family: entry.family || inferModelFamily(cleanId),
      isCustom: Boolean(entry.isCustom),
    });
  }
  for (const preset of presets) {
    if (!map.has(preset.id)) {
      map.set(preset.id, preset);
    }
  }
  return Array.from(map.values());
}

export interface KiroRouteDecision {
  model: string;
  routeCategory: 'code' | 'general' | 'manual';
  reason: string;
}

const TECHNICAL_INTENT_PATTERN =
  /\b(c[oó]digo|code|programa|script|typescript|javascript|python|sql|api|bug|erro|debug|refator|arquitetura|react|node|banco de dados|fun[çc][ãa]o|algoritmo|deploy|docker|regex|html|css|backend|frontend)\b/i;

export function resolveKiroRoute(
  latestPrompt: string,
  options: {
    routingMode: KiroRoutingMode;
    manualModel: string;
    codeModel: string;
    generalModel: string;
  },
): KiroRouteDecision {
  const fallbackModel = options.manualModel.trim() || KIRO_DEFAULT_MODEL;
  if (options.routingMode === 'manual') {
    return {
      model: fallbackModel,
      routeCategory: 'manual',
      reason: `Kiro IA · modelo fixo (${fallbackModel})`,
    };
  }

  const isTechnical = TECHNICAL_INTENT_PATTERN.test(latestPrompt || '');
  if (isTechnical) {
    const chosen = options.codeModel.trim() || KIRO_DEFAULT_CODE_MODEL;
    return {
      model: chosen,
      routeCategory: 'code',
      reason: `Kiro IA · roteamento técnico (${chosen})`,
    };
  }

  const chosen = options.generalModel.trim() || KIRO_DEFAULT_GENERAL_MODEL;
  return {
    model: chosen,
    routeCategory: 'general',
    reason: `Kiro IA · roteamento conversacional (${chosen})`,
  };
}

export function inferDirectProviderForModel(
  modelId: string,
): 'openai' | 'nvidia' | 'gemini' | 'custom' {
  const family = inferModelFamily(modelId);
  if (family === 'ChatGPT') return 'openai';
  if (family === 'NVIDIA') return 'nvidia';
  if (family === 'Gemini') return 'gemini';
  return 'custom';
}

export function resolveGreetingName(
  sessionName: string,
  sessionEmail: string,
  customDisplayName?: string,
): string {
  const manual = (customDisplayName || '').trim();
  if (manual) return manual;

  const emailLocal = (sessionEmail || '').trim().toLowerCase().split('@')[0] || '';
  if (emailLocal.startsWith('philipe')) {
    return 'Philipe';
  }

  const firstToken = (sessionName || '').trim().split(/\s+/)[0];
  return firstToken || 'Operador';
}

export function buildProactiveGreeting(userName: string): string {
  const cleanName = (userName || '').trim() || 'Operador';
  return `Olá, bom dia, seja bem-vindo, ${cleanName}! Tudo pronto por aqui. O que você gostaria de fazer agora? Posso ajudar a organizar suas prioridades do dia, revisar algum projeto técnico ou criar textos, imagens e vídeos.`;
}

export function parseImageSlashCommand(text: string): string | null {
  const match = text.trim().match(/^\/(?:imagem|image|img)\s+(.+)$/i);
  if (!match) return null;
  const prompt = match[1].trim();
  return prompt.length > 0 ? prompt : null;
}

export function resolveActiveModel(settings: AssistantSettings): string {
  if (settings.provider === 'custom') {
    return settings.customModel.trim() || CUSTOM_DEFAULT_MODEL;
  }
  if (settings.provider === 'kiro') {
    if (settings.kiroRoutingMode === 'auto') {
      return `auto (${settings.kiroCodeModel.trim() || KIRO_DEFAULT_CODE_MODEL} / ${settings.kiroGeneralModel.trim() || KIRO_DEFAULT_GENERAL_MODEL})`;
    }
    return settings.kiroModel.trim() || KIRO_DEFAULT_MODEL;
  }
  if (settings.provider === 'gemini') {
    return GEMINI_DEFAULT_MODEL;
  }
  if (settings.provider === 'openai') {
    if (settings.openaiModel === 'custom') {
      return settings.customOpenaiModel.trim() || OPENAI_DEFAULT_CHAT_MODEL;
    }
    return settings.openaiModel.trim() || OPENAI_DEFAULT_CHAT_MODEL;
  }
  if (settings.nvidiaModel === 'custom') {
    return settings.customNvidiaModel.trim() || NVIDIA_PRESET_MODELS[0].id;
  }
  return settings.nvidiaModel.trim() || NVIDIA_PRESET_MODELS[0].id;
}

export function createMessage(
  role: 'user' | 'assistant',
  content: string,
  extras?: {
    source?: 'voice' | 'text';
    provider?: ApiProvider;
    model?: string;
    routeNote?: string;
    imageUrl?: string;
    imagePrompt?: string;
  },
): ChatMessage {
  return {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    role,
    content: content.trim(),
    timestamp: new Date().toISOString(),
    source: extras?.source,
    provider: extras?.provider,
    model: extras?.model,
    routeNote: extras?.routeNote,
    imageUrl: extras?.imageUrl,
    imagePrompt: extras?.imagePrompt,
  };
}

export function deserializeMessages(raw: string | null): ChatMessage[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatMessage =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        typeof item.timestamp === 'string',
    );
  } catch {
    return [];
  }
}

function sanitizeModelList(raw: unknown): ModelCatalogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ModelCatalogEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ModelCatalogEntry).id === 'string' &&
        (item as ModelCatalogEntry).id.trim().length > 0,
    )
    .slice(0, 200)
    .map((item) => ({
      id: item.id.trim(),
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : item.id.trim(),
      family: item.family || inferModelFamily(item.id),
      isCustom: Boolean(item.isCustom),
    }));
}

export function deserializeSettings(raw: string | null): AssistantSettings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
    const validProviders: ApiProvider[] = [
      'custom',
      'kiro',
      'nvidia',
      'openai',
      'gemini',
    ];
    const provider: ApiProvider = validProviders.includes(
      parsed.provider as ApiProvider,
    )
      ? (parsed.provider as ApiProvider)
      : DEFAULT_SETTINGS.provider;

    const kiroRoutingMode: KiroRoutingMode =
      parsed.kiroRoutingMode === 'manual' ? 'manual' : 'auto';

    return {
      provider,
      customBaseUrl:
        typeof parsed.customBaseUrl === 'string' && parsed.customBaseUrl.trim()
          ? parsed.customBaseUrl.trim()
          : DEFAULT_CUSTOM_BASE_URL,
      customApiKey:
        typeof parsed.customApiKey === 'string' ? parsed.customApiKey : '',
      customModel:
        typeof parsed.customModel === 'string' && parsed.customModel.trim()
          ? parsed.customModel.trim()
          : CUSTOM_DEFAULT_MODEL,
      customModelsList: sanitizeModelList(parsed.customModelsList),
      kiroBaseUrl:
        typeof parsed.kiroBaseUrl === 'string' ? parsed.kiroBaseUrl.trim() : '',
      kiroApiKey:
        typeof parsed.kiroApiKey === 'string' ? parsed.kiroApiKey : '',
      kiroModel:
        typeof parsed.kiroModel === 'string' && parsed.kiroModel.trim()
          ? parsed.kiroModel.trim()
          : KIRO_DEFAULT_MODEL,
      kiroRoutingMode,
      kiroCodeModel:
        typeof parsed.kiroCodeModel === 'string' && parsed.kiroCodeModel.trim()
          ? parsed.kiroCodeModel.trim()
          : KIRO_DEFAULT_CODE_MODEL,
      kiroGeneralModel:
        typeof parsed.kiroGeneralModel === 'string' &&
        parsed.kiroGeneralModel.trim()
          ? parsed.kiroGeneralModel.trim()
          : KIRO_DEFAULT_GENERAL_MODEL,
      kiroFallbackToLocalProviders:
        typeof parsed.kiroFallbackToLocalProviders === 'boolean'
          ? parsed.kiroFallbackToLocalProviders
          : DEFAULT_SETTINGS.kiroFallbackToLocalProviders,
      kiroModelsList: sanitizeModelList(parsed.kiroModelsList),
      nvidiaApiKey:
        typeof parsed.nvidiaApiKey === 'string' ? parsed.nvidiaApiKey : '',
      nvidiaEndpoint:
        typeof parsed.nvidiaEndpoint === 'string' &&
        parsed.nvidiaEndpoint.trim()
          ? parsed.nvidiaEndpoint.trim()
          : DEFAULT_NVIDIA_ENDPOINT,
      nvidiaModel:
        typeof parsed.nvidiaModel === 'string' && parsed.nvidiaModel.trim()
          ? parsed.nvidiaModel.trim()
          : DEFAULT_SETTINGS.nvidiaModel,
      customNvidiaModel:
        typeof parsed.customNvidiaModel === 'string'
          ? parsed.customNvidiaModel
          : '',
      openaiApiKey:
        typeof parsed.openaiApiKey === 'string' ? parsed.openaiApiKey : '',
      openaiBaseUrl:
        typeof parsed.openaiBaseUrl === 'string' && parsed.openaiBaseUrl.trim()
          ? parsed.openaiBaseUrl.trim()
          : DEFAULT_OPENAI_BASE_URL,
      openaiModel:
        typeof parsed.openaiModel === 'string' && parsed.openaiModel.trim()
          ? parsed.openaiModel.trim()
          : OPENAI_DEFAULT_CHAT_MODEL,
      customOpenaiModel:
        typeof parsed.customOpenaiModel === 'string'
          ? parsed.customOpenaiModel
          : '',
      openaiImageModel:
        typeof parsed.openaiImageModel === 'string' &&
        parsed.openaiImageModel.trim()
          ? parsed.openaiImageModel.trim()
          : OPENAI_DEFAULT_IMAGE_MODEL,
      openaiVideoModel:
        typeof parsed.openaiVideoModel === 'string' &&
        parsed.openaiVideoModel.trim()
          ? parsed.openaiVideoModel.trim()
          : OPENAI_DEFAULT_VIDEO_MODEL,
      userDisplayName:
        typeof parsed.userDisplayName === 'string'
          ? parsed.userDisplayName.trim()
          : '',
      proactiveGreeting:
        typeof parsed.proactiveGreeting === 'boolean'
          ? parsed.proactiveGreeting
          : DEFAULT_SETTINGS.proactiveGreeting,
      autoSpeak:
        typeof parsed.autoSpeak === 'boolean'
          ? parsed.autoSpeak
          : DEFAULT_SETTINGS.autoSpeak,
      voiceRate:
        typeof parsed.voiceRate === 'number' &&
        parsed.voiceRate >= 0.7 &&
        parsed.voiceRate <= 1.5
          ? parsed.voiceRate
          : DEFAULT_SETTINGS.voiceRate,
      language:
        typeof parsed.language === 'string' && parsed.language.trim()
          ? parsed.language
          : 'pt-BR',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function formatTimeLabel(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

// --- Particle Brain Pure Geometry & Visual State Math ---

export interface BrainParticle {
  x: number;
  y: number;
  z: number;
  hemisphere: 'left' | 'right' | 'stem';
  phase: number;
  baseSize: number;
  layer: 'core' | 'cortex';
}

export interface BrainEdge {
  a: number;
  b: number;
}

export interface BrainStateMetrics {
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  rotationSpeed: number;
  pulseAmplitude: number;
  blinkFactor: number;
  linkOpacity: number;
  glowStrength: number;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a deterministic 3D point cloud shaped like two cerebral hemispheres
 * with cortical ridges and a subtle brain stem, plus nearby synaptic connections.
 */
export function generateBrainGeometry(
  particleCount = 260,
  seed = 1337,
): { particles: BrainParticle[]; edges: BrainEdge[] } {
  const rand = createMulberry32(seed);
  const particles: BrainParticle[] = [];

  for (let i = 0; i < particleCount; i++) {
    const isStem = i >= particleCount - Math.floor(particleCount * 0.08);
    if (isStem) {
      const angle = rand() * Math.PI * 2;
      const r = 0.12 + rand() * 0.14;
      const y = 0.56 + rand() * 0.42;
      particles.push({
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r - 0.18,
        hemisphere: 'stem',
        phase: rand() * Math.PI * 2,
        baseSize: 1.3 + rand() * 1.1,
        layer: 'core',
      });
      continue;
    }

    const hemisphere: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
    const sideSign = hemisphere === 'left' ? -1 : 1;

    // Sample point on deformed ellipsoid mimicking cerebral lobe contours
    const u = rand() * Math.PI * 2;
    const v = Math.acos(2 * rand() - 1);
    const isCore = rand() < 0.28;
    const shellRadius = isCore ? 0.45 + rand() * 0.4 : 0.88 + rand() * 0.14;

    // Cortical gyri/sulci wave undulation
    const foldWave =
      1 +
      0.08 * Math.sin(u * 5 + v * 3) +
      0.05 * Math.cos(v * 7 - u * 2);

    const rx = 0.54 * shellRadius * foldWave;
    const ry = 0.72 * shellRadius * foldWave;
    const rz = 0.96 * shellRadius * foldWave;

    let x = Math.sin(v) * Math.cos(u) * rx;
    let y = Math.cos(v) * ry;
    let z = Math.sin(v) * Math.sin(u) * rz;

    // Push outward to form distinct longitudinal fissure between hemispheres
    x = Math.abs(x) * sideSign + sideSign * 0.12;

    // Slight arch downward toward occipital/temporal lobes
    y += 0.12 * Math.sin(z * 1.4) - 0.04;

    particles.push({
      x,
      y,
      z,
      hemisphere,
      phase: rand() * Math.PI * 2,
      baseSize: isCore ? 1.4 + rand() * 1.1 : 1.7 + rand() * 1.5,
      layer: isCore ? 'core' : 'cortex',
    });
  }

  // Build nearest-neighbor synaptic filaments inside each hemisphere + corpus callosum bridges
  const edges: BrainEdge[] = [];
  const maxDistSq = 0.34 * 0.34;
  const maxEdgesPerNode = 3;

  for (let i = 0; i < particles.length; i++) {
    let added = 0;
    for (let j = i + 1; j < particles.length && added < maxEdgesPerNode; j++) {
      const a = particles[i];
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < maxDistSq) {
        edges.push({ a: i, b: j });
        added++;
      }
    }
  }

  return { particles, edges };
}

export function computeBrainStateMetrics(
  state: BrainState,
  timeSec: number,
  audioLevel = 0,
): BrainStateMetrics {
  const clampedAudio = Math.max(0, Math.min(1, audioLevel));

  switch (state) {
    case 'listening': {
      // Bright electric cyan pulsing while capturing user's voice
      const listenPulse = 0.5 + 0.5 * Math.sin(timeSec * 6.5);
      return {
        primaryRgb: [34, 211, 238], // cyan-400
        secondaryRgb: [103, 232, 249], // cyan-300
        rotationSpeed: 0.45,
        pulseAmplitude: 0.06 + listenPulse * 0.05 + clampedAudio * 0.08,
        blinkFactor: 0.65 + listenPulse * 0.35,
        linkOpacity: 0.34 + listenPulse * 0.22,
        glowStrength: 1.2 + listenPulse * 0.5,
      };
    }
    case 'thinking': {
      // Cobalt-indigo high-frequency neural firing while waiting on API
      const thinkPulse = 0.5 + 0.5 * Math.sin(timeSec * 9.0);
      return {
        primaryRgb: [56, 189, 248], // sky-400
        secondaryRgb: [129, 140, 248], // indigo-400
        rotationSpeed: 0.85,
        pulseAmplitude: 0.05 + thinkPulse * 0.05,
        blinkFactor: 0.55 + thinkPulse * 0.45,
        linkOpacity: 0.4 + thinkPulse * 0.24,
        glowStrength: 1.1 + thinkPulse * 0.45,
      };
    }
    case 'speaking': {
      // Rhythmic high-contrast luminous blink synchronized with speech synthesis
      const speechWave =
        0.5 +
        0.3 * Math.sin(timeSec * 12.5) +
        0.2 * Math.sin(timeSec * 23.0);
      const energy = Math.min(1, speechWave * 0.7 + clampedAudio * 0.55);
      return {
        primaryRgb: [14, 165, 233], // sky-500
        secondaryRgb: [165, 243, 252], // cyan-200 flash peaks
        rotationSpeed: 0.52,
        pulseAmplitude: 0.08 + energy * 0.11,
        blinkFactor: 0.35 + energy * 0.65,
        linkOpacity: 0.38 + energy * 0.36,
        glowStrength: 1.35 + energy * 0.85,
      };
    }
    case 'idle':
    default: {
      const breath = 0.5 + 0.5 * Math.sin(timeSec * 1.4);
      return {
        primaryRgb: [56, 189, 248], // sky-400
        secondaryRgb: [30, 64, 175], // blue-800 metallic core
        rotationSpeed: 0.2,
        pulseAmplitude: 0.02 + breath * 0.015,
        blinkFactor: 0.72 + breath * 0.14,
        linkOpacity: 0.18 + breath * 0.06,
        glowStrength: 0.7 + breath * 0.15,
      };
    }
  }
}
