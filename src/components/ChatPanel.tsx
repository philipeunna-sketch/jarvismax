import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  KeyRound,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ApiProvider,
  AssistantSettings,
  ChatMessage,
} from '../types/jarvis';
import {
  CUSTOM_GATEWAY_PRESET_MODELS,
  GEMINI_DEFAULT_MODEL,
  KIRO_PRESET_MODELS,
  NVIDIA_PRESET_MODELS,
  OPENAI_CHAT_MODELS,
  formatTimeLabel,
  getProviderDisplayLabel,
  groupModelsByFamily,
  mergeModelCatalog,
} from '../utils/jarvisLogic';

interface ChatPanelProps {
  messages: ChatMessage[];
  settings: AssistantSettings;
  isThinking: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  speakingMessageId: string | null;
  interimTranscript: string;
  errorMessage: string | null;
  needsApiKey?: boolean;
  isRefreshingModels?: boolean;
  onSelectProvider: (provider: ApiProvider) => void;
  onSelectModel: (modelId: string) => void;
  onRefreshModels?: () => void;
  onOpenProviderSettings?: () => void;
  onSendMessage: (text: string) => void;
  onClearHistory: () => void;
  onToggleListening: () => void;
  onSpeakMessage: (message: ChatMessage) => void;
  onStopSpeaking: () => void;
  onDismissError: () => void;
  showInlineMic?: boolean;
}

const QUICK_PROMPTS = [
  'Organize 3 prioridades produtivas para hoje',
  'Explique como funciona uma rede neural em 2 frases',
  'Sugira uma arquitetura para um assistente pessoal em nuvem',
];

export function ChatPanel({
  messages,
  settings,
  isThinking,
  isListening,
  isSpeaking,
  speakingMessageId,
  interimTranscript,
  errorMessage,
  needsApiKey = false,
  isRefreshingModels = false,
  onSelectProvider,
  onSelectModel,
  onRefreshModels,
  onOpenProviderSettings,
  onSendMessage,
  onClearHistory,
  onToggleListening,
  onSpeakMessage,
  onStopSpeaking,
  onDismissError,
  showInlineMic = false,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isThinking, interimTranscript]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 4500);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isThinking) return;
    setDraft('');
    onSendMessage(cleaned);
  };

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    onClearHistory();
  };

  return (
    <section
      aria-label="Painel de conversa"
      className="flex flex-col h-full min-h-0 bg-[#09101E] border-t lg:border-t-0 lg:border-l border-slate-800/80"
    >
      {/* Panel header */}
      <div className="border-b border-slate-800/80 shrink-0">
        <div className="flex items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Histórico de Conversa
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums truncate">
              {messages.length}{' '}
              {messages.length === 1 ? 'mensagem' : 'mensagens'} · salvo localmente
            </p>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearClick}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                confirmClear
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{confirmClear ? 'Confirmar limpeza' : 'Limpar'}</span>
            </button>
          )}
        </div>

        {/* Live AI Provider & Model Switcher */}
        <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
          <label htmlFor="quick-provider-select" className="sr-only">
            Selecionar provedor de IA
          </label>
          <select
            id="quick-provider-select"
            value={settings.provider}
            onChange={(e) => onSelectProvider(e.target.value as ApiProvider)}
            className="h-8 rounded-lg bg-[#0D1629] border border-slate-700/80 px-2.5 text-xs font-medium text-slate-100 focus:outline-none focus:border-cyan-400 cursor-pointer"
          >
            <option value="custom" className="bg-[#0B1220]">
              {getProviderDisplayLabel('custom', settings.customBaseUrl)}
            </option>
            <option value="kiro" className="bg-[#0B1220]">
              Kiro IA
            </option>
            <option value="openai" className="bg-[#0B1220]">
              OpenAI (ChatGPT)
            </option>
            <option value="nvidia" className="bg-[#0B1220]">
              NVIDIA NIM
            </option>
            <option value="gemini" className="bg-[#0B1220]">
              Gemini
            </option>
          </select>

          <label htmlFor="quick-model-select" className="sr-only">
            Selecionar modelo de IA
          </label>
          {settings.provider === 'custom' && (
            <select
              id="quick-model-select"
              value={settings.customModel}
              onChange={(e) => onSelectModel(e.target.value)}
              className="flex-1 min-w-[160px] h-8 rounded-lg bg-[#0D1629] border border-slate-700/80 px-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              {groupModelsByFamily(
                mergeModelCatalog(
                  CUSTOM_GATEWAY_PRESET_MODELS,
                  settings.customModelsList,
                ),
              ).map((group) => (
                <optgroup
                  key={group.family}
                  label={group.family}
                  className="bg-[#0B1220] text-slate-300"
                >
                  {group.items.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      className="bg-[#0B1220] text-slate-100"
                    >
                      {m.label === m.id ? m.id : `${m.label}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}

          {settings.provider === 'kiro' && (
            <select
              id="quick-model-select"
              value={
                settings.kiroRoutingMode === 'auto'
                  ? '__auto__'
                  : settings.kiroModel
              }
              onChange={(e) => onSelectModel(e.target.value)}
              className="flex-1 min-w-[160px] h-8 rounded-lg bg-[#0D1629] border border-slate-700/80 px-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="__auto__" className="bg-[#0B1220]">
                Auto ({settings.kiroCodeModel} / {settings.kiroGeneralModel})
              </option>
              {groupModelsByFamily(
                mergeModelCatalog(KIRO_PRESET_MODELS, settings.kiroModelsList),
              ).map((group) => (
                <optgroup
                  key={group.family}
                  label={group.family}
                  className="bg-[#0B1220] text-slate-300"
                >
                  {group.items.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      className="bg-[#0B1220] text-slate-100"
                    >
                      {m.label === m.id ? m.id : `${m.label}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}

          {settings.provider === 'openai' && (
            <select
              id="quick-model-select"
              value={settings.openaiModel}
              onChange={(e) => onSelectModel(e.target.value)}
              className="flex-1 min-w-[160px] h-8 rounded-lg bg-[#0D1629] border border-slate-700/80 px-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              {OPENAI_CHAT_MODELS.filter((m) => m.id !== 'custom').map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0B1220]">
                  {m.label} ({m.id})
                </option>
              ))}
            </select>
          )}

          {settings.provider === 'nvidia' && (
            <select
              id="quick-model-select"
              value={settings.nvidiaModel}
              onChange={(e) => onSelectModel(e.target.value)}
              className="flex-1 min-w-[160px] h-8 rounded-lg bg-[#0D1629] border border-slate-700/80 px-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              {NVIDIA_PRESET_MODELS.filter((m) => m.id !== 'custom').map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0B1220]">
                  {m.label}
                </option>
              ))}
            </select>
          )}

          {settings.provider === 'gemini' && (
            <span className="flex-1 min-w-[140px] h-8 inline-flex items-center rounded-lg bg-[#0D1629] border border-slate-800 px-2.5 text-xs font-mono text-cyan-200 truncate">
              {GEMINI_DEFAULT_MODEL}
            </span>
          )}

          {(settings.provider === 'custom' || settings.provider === 'kiro') &&
            onRefreshModels && (
              <button
                type="button"
                onClick={onRefreshModels}
                disabled={isRefreshingModels}
                aria-label="Buscar modelos disponíveis na API"
                title="Buscar modelos disponíveis na API"
                className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-700/80 hover:border-cyan-400/60 bg-[#0D1629] text-cyan-400 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isRefreshingModels ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                )}
              </button>
            )}

          {needsApiKey && onOpenProviderSettings && (
            <button
              type="button"
              onClick={onOpenProviderSettings}
              className="h-8 shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-500/15 border border-amber-500/35 px-2.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <KeyRound aria-hidden="true" className="h-3 w-3" />
              <span>Configurar chave</span>
            </button>
          )}
        </div>
      </div>

      {/* Transcript stream */}
      <div
        data-testid="chat-messages"
        className="flex-1 overflow-y-auto px-5 py-5 space-y-4 min-h-0"
      >
        {messages.length === 0 && !interimTranscript ? (
          <div className="h-full flex flex-col justify-center items-center text-center px-4 py-8 space-y-5">
            <div className="space-y-1.5 max-w-sm">
              <p className="font-display text-base font-medium text-slate-100">
                Pronto para ajudar
              </p>
              <p className="text-sm text-slate-400 leading-relaxed">
                Clique no microfone para falar com JARVIS ou envie uma mensagem
                abaixo. Todo o histórico permanece salvo no navegador.
              </p>
            </div>
            <div className="w-full max-w-md space-y-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  disabled={isThinking}
                  className="w-full text-left rounded-xl bg-[#0D1629] hover:bg-[#12203A] border border-slate-800/90 hover:border-cyan-500/40 px-4 py-3 text-xs sm:text-sm text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isThisMessageSpeaking =
                isSpeaking && speakingMessageId === msg.id;

              return (
                <article
                  key={msg.id}
                  data-role={msg.role}
                  className={`flex flex-col ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words space-y-3 ${
                      isUser
                        ? 'bg-sky-500/18 border border-sky-400/30 text-slate-100 rounded-br-md'
                        : 'bg-[#0F192D] border border-slate-800 text-slate-100 rounded-bl-md'
                    }`}
                  >
                    {msg.content && <p>{msg.content}</p>}
                    {msg.imageUrl && (
                      <div className="space-y-2">
                        <img
                          src={msg.imageUrl}
                          alt={msg.imagePrompt || 'Imagem gerada pela OpenAI'}
                          referrerPolicy="no-referrer"
                          className="w-full max-w-[360px] rounded-xl border border-slate-700/80 bg-[#060A12]"
                        />
                        <a
                          href={msg.imageUrl}
                          download={`jarvis-${msg.id}.png`}
                          className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300"
                        >
                          <Download aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Baixar imagem PNG</span>
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500 px-1">
                    <span>{isUser ? 'Você' : 'JARVIS'}</span>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={msg.timestamp}
                      className="font-mono tabular-nums"
                    >
                      {formatTimeLabel(msg.timestamp)}
                    </time>
                    {msg.source === 'voice' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Voz</span>
                      </>
                    )}
                    {!isUser && msg.routeNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-cyan-400/80 truncate max-w-[240px]">
                          {msg.routeNote}
                        </span>
                      </>
                    )}
                    {!isUser && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            isThisMessageSpeaking
                              ? onStopSpeaking()
                              : onSpeakMessage(msg)
                          }
                          aria-label={
                            isThisMessageSpeaking
                              ? 'Parar leitura desta resposta'
                              : 'Ouvir resposta do JARVIS'
                          }
                          className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
                        >
                          {isThisMessageSpeaking ? (
                            <>
                              <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>Parar</span>
                            </>
                          ) : (
                            <>
                              <Volume2 aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>Ouvir</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}

            {interimTranscript && (
              <div className="flex flex-col items-end">
                <div className="max-w-[88%] rounded-2xl rounded-br-md px-4 py-3 text-sm bg-cyan-500/12 border border-cyan-400/35 text-cyan-100 italic">
                  {interimTranscript}
                </div>
                <span className="mt-1 text-[11px] text-cyan-400 px-1">
                  Transcrevendo fala em tempo real...
                </span>
              </div>
            )}

            {isThinking && (
              <div
                role="status"
                className="flex items-center gap-2.5 text-xs text-slate-400 py-1"
              >
                <Loader2
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin text-cyan-400"
                />
                <span>JARVIS está elaborando a resposta...</span>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Inline error notice */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-5 mb-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-rose-200 shrink-0"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              aria-hidden="true"
              className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
            />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-rose-300 hover:text-white shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-slate-800/80 bg-[#080E1A] shrink-0"
      >
        <div className="flex items-center gap-2">
          {showInlineMic && (
            <button
              type="button"
              onClick={onToggleListening}
              aria-label={isListening ? 'Parar escuta por voz' : 'Ativar microfone'}
              className={`h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                isListening
                  ? 'bg-cyan-400 border-cyan-300 text-slate-950'
                  : 'bg-[#0D1629] border-slate-700/80 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-300'
              }`}
            >
              {isListening ? (
                <MicOff aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Mic aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
          )}

          <label htmlFor="chat-message-input" className="sr-only">
            Mensagem para o JARVIS
          </label>
          <input
            id="chat-message-input"
            type="text"
            placeholder="Digite uma mensagem ou /imagem descrição..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={isThinking}
            className="flex-1 min-w-0 h-11 rounded-xl bg-[#0D1629] border border-slate-700/80 px-4 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 disabled:opacity-60"
          />

          <button
            type="submit"
            disabled={isThinking || !draft.trim()}
            className="h-11 shrink-0 inline-flex items-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm px-4 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            <Send aria-hidden="true" className="h-4 w-4" />
            <span>Enviar</span>
          </button>
        </div>
      </form>
    </section>
  );
}
