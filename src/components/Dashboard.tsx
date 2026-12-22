import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Settings,
  Volume2,
  VolumeX,
  Wand2,
  Wifi,
} from 'lucide-react';
import type {
  ApiProvider,
  AssistantMode,
  AssistantSettings,
  BrainState,
  ChatMessage,
  ConnectionState,
  ConnectionTestResult,
  GeneratedImageItem,
  UserSession,
} from '../types/jarvis';
import {
  DEFAULT_CUSTOM_BASE_URL,
  buildProactiveGreeting,
  createMessage,
  getProviderDisplayLabel,
  normalizeFetchedModels,
  parseImageSlashCommand,
  resolveActiveModel,
  resolveGreetingName,
} from '../utils/jarvisLogic';
import {
  fetchProviderModels,
  generateOpenAiImage,
  logoutSession,
  sendChatMessage,
} from '../services/jarvisApi';
import { useSpeechAssistant } from '../hooks/useSpeechAssistant';
import { ParticleBrainCanvas } from './ParticleBrainCanvas';
import { ChatPanel } from './ChatPanel';
import { MediaStudioPanel } from './MediaStudioPanel';
import { SettingsModal } from './SettingsModal';

interface DashboardProps {
  session: UserSession;
  settings: AssistantSettings;
  messages: ChatMessage[];
  onUpdateSettings: (next: AssistantSettings) => void;
  onUpdateMessages: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onLogout: () => void;
}

const BRAIN_STATE_COPY: Record<
  BrainState,
  { title: string; subtitle: string }
> = {
  idle: {
    title: 'Em espera',
    subtitle: 'Toque no microfone, converse no chat ou gere mídias no Estúdio.',
  },
  listening: {
    title: 'Ouvindo você',
    subtitle: 'Fale naturalmente. O texto aparecerá em tempo real.',
  },
  thinking: {
    title: 'Processando',
    subtitle: 'Consultando a inteligência artificial...',
  },
  speaking: {
    title: 'JARVIS falando',
    subtitle: 'Partículas sincronizadas com a saída de áudio.',
  },
};

export function Dashboard({
  session,
  settings,
  messages,
  onUpdateSettings,
  onUpdateMessages,
  onLogout,
}: DashboardProps) {
  const [mode, setMode] = useState<AssistantMode>('voice');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsProviderFocus, setSettingsProviderFocus] = useState<
    ApiProvider | undefined
  >(undefined);
  const [isThinking, setIsThinking] = useState(false);
  const [isStudioBusy, setIsStudioBusy] = useState(false);
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('untested');
  const [customServerConfigured, setCustomServerConfigured] = useState(false);
  const [kiroServerConfigured, setKiroServerConfigured] = useState(false);
  const [nvidiaServerKeyConfigured, setNvidiaServerKeyConfigured] = useState(false);
  const [openaiServerKeyConfigured, setOpenaiServerKeyConfigured] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Verify backend health on mount / settings change for accurate connection status
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => res.json())
      .then(
        (data: {
          status?: string;
          geminiConfigured?: boolean;
          nvidiaServerKeyConfigured?: boolean;
          openaiServerKeyConfigured?: boolean;
          customServerConfigured?: boolean;
          kiroServerConfigured?: boolean;
        }) => {
          if (!active) return;
          const hasServerGemini = Boolean(data.geminiConfigured);
          const hasServerNvidia = Boolean(data.nvidiaServerKeyConfigured);
          const hasServerOpenAi = Boolean(data.openaiServerKeyConfigured);
          const hasServerCustom = Boolean(data.customServerConfigured);
          const hasServerKiro = Boolean(data.kiroServerConfigured);

          setGeminiConfigured(hasServerGemini);
          setNvidiaServerKeyConfigured(hasServerNvidia);
          setOpenaiServerKeyConfigured(hasServerOpenAi);
          setCustomServerConfigured(hasServerCustom);
          setKiroServerConfigured(hasServerKiro);

          const customReady =
            hasServerCustom || Boolean(settings.customApiKey.trim());
          const kiroDirectReady =
            hasServerKiro ||
            Boolean(settings.kiroBaseUrl.trim() && settings.kiroApiKey.trim());
          const openAiReady =
            hasServerOpenAi || Boolean(settings.openaiApiKey.trim());
          const nvidiaReady =
            hasServerNvidia || Boolean(settings.nvidiaApiKey.trim());

          if (settings.provider === 'custom') {
            setConnectionState(customReady ? 'connected' : 'untested');
          } else if (settings.provider === 'kiro') {
            const kiroReady =
              kiroDirectReady ||
              (settings.kiroFallbackToLocalProviders &&
                (customReady || openAiReady || nvidiaReady || hasServerGemini));
            setConnectionState(kiroReady ? 'connected' : 'untested');
          } else if (settings.provider === 'gemini') {
            setConnectionState(hasServerGemini ? 'connected' : 'untested');
          } else if (settings.provider === 'openai') {
            setConnectionState(openAiReady ? 'connected' : 'untested');
          } else {
            setConnectionState(nvidiaReady ? 'connected' : 'untested');
          }
        },
      )
      .catch(() => {
        if (active) setConnectionState('error');
      });
    return () => {
      active = false;
    };
  }, [
    settings.provider,
    settings.customBaseUrl,
    settings.customApiKey,
    settings.kiroBaseUrl,
    settings.kiroApiKey,
    settings.kiroFallbackToLocalProviders,
    settings.nvidiaApiKey,
    settings.openaiApiKey,
  ]);

  const handleAssistantInteraction = useCallback(
    async (
      text: string,
      source: 'voice' | 'text',
      speakFn?: (reply: string) => void,
    ) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      setApiError(null);
      const userMsg = createMessage('user', cleaned, { source });
      const nextHistory = [...messages, userMsg];
      onUpdateMessages(() => nextHistory);
      setIsThinking(true);

      try {
        const imageCommandPrompt = parseImageSlashCommand(cleaned);
        if (imageCommandPrompt) {
          const imgRes = await generateOpenAiImage(
            {
              prompt: imageCommandPrompt,
              size: '1024x1024',
              model: settings.openaiImageModel,
            },
            settings,
            session.token,
          );
          const replyText = `Imagem gerada via OpenAI (${imgRes.model}):`;
          const assistantMsg = createMessage('assistant', replyText, {
            provider: 'openai',
            model: imgRes.model,
            imageUrl: imgRes.imageUrl,
            imagePrompt: imageCommandPrompt,
          });
          onUpdateMessages((prev) => [...prev, assistantMsg]);
          if (settings.autoSpeak && speakFn) {
            setSpeakingMessageId(assistantMsg.id);
            speakFn('Sua imagem foi gerada com sucesso.');
          }
          return;
        }

        const result = await sendChatMessage(nextHistory, settings, session.token);
        const assistantMsg = createMessage('assistant', result.reply, {
          provider: result.provider,
          model: result.model,
          routeNote: result.routeNote,
        });
        onUpdateMessages((prev) => [...prev, assistantMsg]);
        setConnectionState('connected');

        if ((settings.autoSpeak || source === 'voice') && speakFn) {
          setSpeakingMessageId(assistantMsg.id);
          speakFn(result.reply);
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Erro ao obter resposta do assistente.';
        setApiError(message);
        setConnectionState('error');
      } finally {
        setIsThinking(false);
      }
    },
    [messages, onUpdateMessages, session.token, settings],
  );

  const speakFnRef = useRef<((text: string) => void) | undefined>(undefined);

  const speech = useSpeechAssistant({
    language: settings.language,
    voiceRate: settings.voiceRate,
    onFinalTranscript: (transcript) => {
      void handleAssistantInteraction(transcript, 'voice', speakFnRef.current);
    },
  });

  useEffect(() => {
    speakFnRef.current = speech.speak;
  }, [speech.speak]);

  useEffect(() => {
    if (!speech.isSpeaking && speakingMessageId) {
      setSpeakingMessageId(null);
    }
  }, [speech.isSpeaking, speakingMessageId]);

  const hasGreetedRef = useRef(false);
  const greetingName = resolveGreetingName(
    session.name,
    session.email,
    settings.userDisplayName,
  );

  // Proactive welcome voice greeting upon entering the dashboard
  useEffect(() => {
    if (hasGreetedRef.current) return;
    hasGreetedRef.current = true;

    if (!settings.proactiveGreeting) return;

    const greetingText = buildProactiveGreeting(greetingName);
    const greetingMsg = createMessage('assistant', greetingText, {
      provider: settings.provider,
      model: resolveActiveModel(settings),
    });

    onUpdateMessages((prev) => {
      const last = prev[prev.length - 1];
      const isRecentDuplicate =
        last &&
        last.role === 'assistant' &&
        last.content === greetingMsg.content &&
        Date.now() - new Date(last.timestamp).getTime() < 60_000;
      return isRecentDuplicate ? prev : [...prev, greetingMsg];
    });

    setSpeakingMessageId(greetingMsg.id);
    speech.speak(greetingText);
    // Intentionally trigger once per dashboard login session mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const brainState: BrainState = speech.isListening
    ? 'listening'
    : isThinking || isStudioBusy
      ? 'thinking'
      : speech.isSpeaking
        ? 'speaking'
        : 'idle';

  const activeModel = resolveActiveModel(settings);
  const providerLabel = getProviderDisplayLabel(
    settings.provider,
    settings.customBaseUrl,
  );

  const handleSaveSettings = (
    nextSettings: AssistantSettings,
    testResult?: ConnectionTestResult,
  ) => {
    onUpdateSettings(nextSettings);
    if (testResult) {
      setConnectionState(testResult.ok ? 'connected' : 'error');
    } else if (
      nextSettings.provider === 'custom' &&
      !customServerConfigured &&
      !nextSettings.customApiKey.trim()
    ) {
      setConnectionState('untested');
    } else if (
      nextSettings.provider === 'kiro' &&
      !kiroServerConfigured &&
      (!nextSettings.kiroBaseUrl.trim() || !nextSettings.kiroApiKey.trim()) &&
      !(
        nextSettings.kiroFallbackToLocalProviders &&
        (customServerConfigured ||
          Boolean(nextSettings.customApiKey.trim()) ||
          openaiServerKeyConfigured ||
          nextSettings.openaiApiKey.trim() ||
          nvidiaServerKeyConfigured ||
          nextSettings.nvidiaApiKey.trim() ||
          geminiConfigured)
      )
    ) {
      setConnectionState('untested');
    } else if (
      nextSettings.provider === 'nvidia' &&
      !nvidiaServerKeyConfigured &&
      !nextSettings.nvidiaApiKey.trim()
    ) {
      setConnectionState('untested');
    } else if (
      nextSettings.provider === 'openai' &&
      !openaiServerKeyConfigured &&
      !nextSettings.openaiApiKey.trim()
    ) {
      setConnectionState('untested');
    } else {
      setConnectionState('connected');
    }
    showToast('success', 'Configurações salvas no navegador.');
  };

  const handleSendText = (text: string) => {
    void handleAssistantInteraction(text, 'text', speech.speak);
  };

  const handleSpeakExistingMessage = (msg: ChatMessage) => {
    setSpeakingMessageId(msg.id);
    speech.speak(msg.content);
  };

  const handleClearHistory = () => {
    speech.stopSpeaking();
    onUpdateMessages(() => []);
    showToast('success', 'Histórico de mensagens limpo.');
  };

  const handleSendStudioImageToChat = (item: GeneratedImageItem) => {
    const assistantMsg = createMessage(
      'assistant',
      `Imagem criada no Estúdio OpenAI (${item.model}): ${item.prompt}`,
      {
        provider: 'openai',
        model: item.model,
        imageUrl: item.imageUrl,
        imagePrompt: item.prompt,
      },
    );
    onUpdateMessages((prev) => [...prev, assistantMsg]);
    setMode('chat');
    showToast('success', 'Imagem enviada para o histórico do chat.');
  };

  const openSettings = (focusProvider?: ApiProvider) => {
    setSettingsProviderFocus(focusProvider);
    setIsSettingsOpen(true);
  };

  const handleQuickSelectProvider = (provider: ApiProvider) => {
    setApiError(null);
    onUpdateSettings({ ...settings, provider });
    showToast(
      'success',
      `Provedor alterado para ${getProviderDisplayLabel(provider, settings.customBaseUrl)}.`,
    );
  };

  const handleQuickSelectModel = (modelId: string) => {
    setApiError(null);
    if (settings.provider === 'custom') {
      onUpdateSettings({ ...settings, customModel: modelId });
    } else if (settings.provider === 'kiro') {
      if (modelId === '__auto__') {
        onUpdateSettings({ ...settings, kiroRoutingMode: 'auto' });
      } else {
        onUpdateSettings({
          ...settings,
          kiroRoutingMode: 'manual',
          kiroModel: modelId,
        });
      }
    } else if (settings.provider === 'openai') {
      onUpdateSettings({ ...settings, openaiModel: modelId });
    } else if (settings.provider === 'nvidia') {
      onUpdateSettings({ ...settings, nvidiaModel: modelId });
    }
  };

  const handleQuickRefreshModels = async () => {
    const target = settings.provider === 'kiro' ? 'kiro' : 'custom';
    const baseUrl =
      target === 'custom'
        ? settings.customBaseUrl.trim() || DEFAULT_CUSTOM_BASE_URL
        : settings.kiroBaseUrl.trim();
    const apiKey =
      target === 'custom' ? settings.customApiKey : settings.kiroApiKey;
    const serverReady =
      target === 'custom' ? customServerConfigured : kiroServerConfigured;

    if (!serverReady && !apiKey.trim()) {
      openSettings(target);
      showToast(
        'error',
        'Adicione sua chave de API para buscar os modelos disponíveis.',
      );
      return;
    }

    setIsRefreshingModels(true);
    try {
      const result = await fetchProviderModels(
        {
          provider: target,
          baseUrl,
          apiKey: apiKey.trim(),
        },
        session.token,
      );

      if (result.models.length === 0) {
        showToast('error', 'Nenhum modelo retornado pelo endpoint /models.');
        return;
      }

      if (target === 'custom') {
        const manualExisting = settings.customModelsList.filter(
          (m) => m.isCustom,
        );
        const merged = normalizeFetchedModels(
          result.models.map((m) => m.id),
          manualExisting,
        );
        onUpdateSettings({
          ...settings,
          customModelsList: merged,
          customModel: merged.some((m) => m.id === settings.customModel)
            ? settings.customModel
            : merged[0].id,
        });
      } else {
        const manualExisting = settings.kiroModelsList.filter(
          (m) => m.isCustom,
        );
        const merged = normalizeFetchedModels(
          result.models.map((m) => m.id),
          manualExisting,
        );
        onUpdateSettings({
          ...settings,
          kiroModelsList: merged,
          kiroModel: merged.some((m) => m.id === settings.kiroModel)
            ? settings.kiroModel
            : merged[0].id,
        });
      }

      showToast(
        'success',
        `${result.count} modelos carregados de ${getProviderDisplayLabel(target, settings.customBaseUrl)}.`,
      );
    } catch (error) {
      showToast(
        'error',
        error instanceof Error
          ? error.message
          : 'Erro ao buscar modelos na API.',
      );
    } finally {
      setIsRefreshingModels(false);
    }
  };

  const combinedError = apiError || speech.speechError;

  return (
    <div
      data-testid="jarvis-dashboard"
      data-mode={mode}
      data-brain-state={brainState}
      className="min-h-screen lg:h-screen w-full flex flex-col bg-[#060A12] text-slate-100 lg:overflow-hidden"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 h-16 border-b border-slate-800/80 bg-[#080E1A] shrink-0">
        {/* Zone 1: Brand wordmark + real connection state */}
        <div className="flex items-center gap-4 min-w-0">
          <span className="font-display text-lg font-bold tracking-[0.2em] text-white whitespace-nowrap shrink-0">
            JARVIS
          </span>

          <span
            aria-hidden="true"
            className="hidden sm:inline-block h-4 w-px bg-slate-800"
          />

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400 min-w-0">
            <Wifi
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 ${
                connectionState === 'connected'
                  ? 'text-emerald-400'
                  : connectionState === 'error'
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            />
            <span className="whitespace-nowrap text-slate-200 font-medium">
              {connectionState === 'connected'
                ? 'Conectado'
                : connectionState === 'error'
                  ? 'Erro de conexão'
                  : 'Configurar chave'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-mono text-slate-400 max-w-[260px]">
              {providerLabel} / {activeModel}
            </span>
          </div>
        </div>

        {/* Zone 2: Mode switcher (Voz / Chat / Estúdio) */}
        <div
          role="group"
          aria-label="Modo de interação"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1526] border border-slate-800 shrink-0"
        >
          <button
            type="button"
            onClick={() => setMode('voice')}
            aria-pressed={mode === 'voice'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'voice'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Mic aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Voz</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('chat')}
            aria-pressed={mode === 'chat'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'chat'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('studio')}
            aria-pressed={mode === 'studio'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'studio'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wand2 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Estúdio</span>
          </button>
        </div>

        {/* Zone 3: Settings & session controls */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline-block text-xs text-slate-400 mr-1 max-w-[140px] truncate">
            {greetingName}
          </span>

          <button
            type="button"
            onClick={() => openSettings(undefined)}
            aria-label="Abrir configurações"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 hover:border-cyan-400/60 bg-[#0D1526] px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Configurações</span>
          </button>

          <button
            type="button"
            onClick={() => {
              speech.stopListening();
              speech.stopSpeaking();
              void logoutSession(session.token);
              onLogout();
            }}
            aria-label="Sair da conta"
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sair</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Neural Core / Voice Stage */}
        <section
          aria-label="Núcleo neural e controle de voz"
          className={`flex flex-col items-center justify-between px-6 py-6 sm:py-8 relative transition-all ${
            mode === 'voice'
              ? 'lg:flex-[1.15] min-h-[430px] lg:min-h-0'
              : 'lg:w-[320px] xl:w-[360px] shrink-0 py-4 lg:py-8'
          }`}
        >
          {/* Compact mobile connection line */}
          <div className="md:hidden flex items-center gap-2 text-xs text-slate-400 mb-2">
            <Wifi
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${
                connectionState === 'connected'
                  ? 'text-emerald-400'
                  : connectionState === 'error'
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            />
            <span>{providerLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono truncate max-w-[180px]">
              {activeModel}
            </span>
          </div>

          {/* Particle Brain Canvas */}
          <div
            className={`w-full flex items-center justify-center flex-1 min-h-0 ${
              mode === 'voice'
                ? 'max-w-[360px] sm:max-w-[440px] aspect-square lg:max-h-[460px]'
                : 'max-w-[160px] lg:max-w-[260px] aspect-square'
            }`}
          >
            <ParticleBrainCanvas
              state={brainState}
              audioLevel={speech.audioLevel}
            />
          </div>

          {/* State readout + live voice dock */}
          <div className="w-full max-w-md flex flex-col items-center text-center space-y-4 mt-2">
            <div className="space-y-1">
              <p
                data-testid="brain-status-label"
                className="font-display text-lg font-semibold text-white"
              >
                {BRAIN_STATE_COPY[brainState].title}
              </p>
              <p className="text-xs sm:text-sm text-slate-400">
                {speech.interimTranscript
                  ? `“${speech.interimTranscript}”`
                  : BRAIN_STATE_COPY[brainState].subtitle}
              </p>
            </div>

            {/* Primary Voice Controls */}
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={speech.toggleListening}
                disabled={isThinking}
                aria-label={
                  speech.isListening
                    ? 'Parar captura de voz'
                    : 'Falar com JARVIS'
                }
                className={`inline-flex items-center justify-center gap-2.5 rounded-full font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#060A12] cursor-pointer disabled:opacity-60 ${
                  mode === 'voice' ? 'px-7 py-4 text-sm' : 'px-5 py-3 text-xs'
                } ${
                  speech.isListening
                    ? 'bg-cyan-300 text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.45)]'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.22)]'
                }`}
              >
                {speech.isListening ? (
                  <>
                    <MicOff aria-hidden="true" className="h-5 w-5" />
                    <span>Parar escuta</span>
                  </>
                ) : (
                  <>
                    <Mic aria-hidden="true" className="h-5 w-5" />
                    <span>Falar com JARVIS</span>
                  </>
                )}
              </button>

              {speech.isSpeaking ? (
                <button
                  type="button"
                  onClick={speech.stopSpeaking}
                  aria-label="Interromper fala do JARVIS"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#0D1629] hover:border-cyan-400/60 px-4 py-3.5 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  <VolumeX aria-hidden="true" className="h-4 w-4 text-cyan-400" />
                  <span>Silenciar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      autoSpeak: !settings.autoSpeak,
                    })
                  }
                  aria-label={
                    settings.autoSpeak
                      ? 'Desativar resposta automática por voz'
                      : 'Ativar resposta automática por voz'
                  }
                  aria-pressed={settings.autoSpeak}
                  className="inline-flex items-center justify-center h-12 w-12 rounded-full border border-slate-800 bg-[#0D1629] hover:border-slate-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title={
                    settings.autoSpeak
                      ? 'Voz automática ativada'
                      : 'Voz automática desativada'
                  }
                >
                  {settings.autoSpeak ? (
                    <Volume2 aria-hidden="true" className="h-4 w-4 text-cyan-400" />
                  ) : (
                    <VolumeX aria-hidden="true" className="h-4 w-4 text-slate-500" />
                  )}
                </button>
              )}
            </div>
            {connectionState === 'untested' &&
              (settings.provider === 'custom' ||
                settings.provider === 'kiro') && (
                <button
                  type="button"
                  onClick={() => openSettings(settings.provider)}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
                >
                  {settings.provider === 'custom'
                    ? 'Configurar chave Token Shop'
                    : 'Configurar Kiro IA e roteamento'}
                </button>
              )}
          </div>
        </section>

        {/* Right Workspace: Chat Panel or OpenAI Media Studio */}
        <div
          className={`flex flex-col min-h-[460px] lg:min-h-0 ${
            mode === 'voice' ? 'lg:flex-[0.95]' : 'lg:flex-1'
          }`}
        >
          {mode === 'studio' ? (
            <MediaStudioPanel
              authToken={session.token}
              settings={settings}
              openaiServerKeyConfigured={openaiServerKeyConfigured}
              onBusyChange={setIsStudioBusy}
              onSendImageToChat={handleSendStudioImageToChat}
              onOpenOpenAiSettings={() => openSettings('openai')}
            />
          ) : (
            <ChatPanel
              messages={messages}
              settings={settings}
              isThinking={isThinking}
              isListening={speech.isListening}
              isSpeaking={speech.isSpeaking}
              speakingMessageId={speakingMessageId}
              interimTranscript={speech.interimTranscript}
              errorMessage={combinedError}
              needsApiKey={connectionState === 'untested'}
              isRefreshingModels={isRefreshingModels}
              onSelectProvider={handleQuickSelectProvider}
              onSelectModel={handleQuickSelectModel}
              onRefreshModels={() => void handleQuickRefreshModels()}
              onOpenProviderSettings={() => openSettings(settings.provider)}
              onSendMessage={handleSendText}
              onClearHistory={handleClearHistory}
              onToggleListening={speech.toggleListening}
              onSpeakMessage={handleSpeakExistingMessage}
              onStopSpeaking={speech.stopSpeaking}
              onDismissError={() => {
                setApiError(null);
                speech.clearSpeechError();
              }}
              showInlineMic={mode === 'chat'}
            />
          )}
        </div>
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        authToken={session.token}
        customServerConfigured={customServerConfigured}
        kiroServerConfigured={kiroServerConfigured}
        nvidiaServerKeyConfigured={nvidiaServerKeyConfigured}
        openaiServerKeyConfigured={openaiServerKeyConfigured}
        initialProviderFocus={settingsProviderFocus}
        settings={settings}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      {/* Non-blocking status toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-xl ${
            toast.type === 'success'
              ? 'bg-[#0C192C] border-emerald-500/40 text-emerald-200'
              : 'bg-[#1D1017] border-rose-500/40 text-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertCircle aria-hidden="true" className="h-4 w-4 text-rose-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
