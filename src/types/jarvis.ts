export type ApiProvider = 'custom' | 'kiro' | 'nvidia' | 'openai' | 'gemini';

export type KiroRoutingMode = 'auto' | 'manual';

export type BrainState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type AssistantMode = 'voice' | 'chat' | 'studio';

export type ConnectionState = 'connected' | 'untested' | 'testing' | 'error';

export interface UserSession {
  email: string;
  name: string;
  token: string;
  loggedInAt: string;
}

export interface ModelCatalogEntry {
  id: string;
  label: string;
  family?: 'Claude' | 'ChatGPT' | 'Gemini' | 'NVIDIA' | 'DeepSeek' | 'Outro';
  isCustom?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'voice' | 'text';
  provider?: ApiProvider;
  model?: string;
  routeNote?: string;
  imageUrl?: string;
  imagePrompt?: string;
}

export interface AssistantSettings {
  provider: ApiProvider;
  // Gateway / Custom Base URL (primary default)
  customBaseUrl: string;
  customApiKey: string;
  customModel: string;
  customModelsList: ModelCatalogEntry[];
  // Kiro IA + intelligent routing
  kiroBaseUrl: string;
  kiroApiKey: string;
  kiroModel: string;
  kiroRoutingMode: KiroRoutingMode;
  kiroCodeModel: string;
  kiroGeneralModel: string;
  kiroFallbackToLocalProviders: boolean;
  kiroModelsList: ModelCatalogEntry[];
  // NVIDIA NIM
  nvidiaApiKey: string;
  nvidiaEndpoint: string;
  nvidiaModel: string;
  customNvidiaModel: string;
  // OpenAI
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  customOpenaiModel: string;
  openaiImageModel: string;
  openaiVideoModel: string;
  // Voice & proactive assistant
  userDisplayName: string;
  proactiveGreeting: boolean;
  autoSpeak: boolean;
  voiceRate: number;
  language: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  provider: ApiProvider;
  model: string;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  imageUrl: string;
  model: string;
  size: string;
  createdAt: string;
}

export interface VideoJobItem {
  id: string;
  prompt: string;
  model: string;
  size: string;
  seconds: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  progress?: number;
  error?: string;
  videoBlobUrl?: string;
  createdAt: string;
}
