import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Route,
  ShieldAlert,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ApiProvider,
  AssistantSettings,
  ConnectionTestResult,
  ModelCatalogEntry,
} from '../types/jarvis';
import {
  CUSTOM_GATEWAY_PRESET_MODELS,
  DEFAULT_CUSTOM_BASE_URL,
  DEFAULT_NVIDIA_ENDPOINT,
  DEFAULT_OPENAI_BASE_URL,
  GEMINI_DEFAULT_MODEL,
  KIRO_PRESET_MODELS,
  NVIDIA_PRESET_MODELS,
  OPENAI_CHAT_MODELS,
  OPENAI_IMAGE_MODELS,
  OPENAI_VIDEO_MODELS,
  groupModelsByFamily,
  inferModelFamily,
  mergeModelCatalog,
  normalizeFetchedModels,
  resolveActiveModel,
  validateExternalAiBaseUrl,
  validateNvidiaEndpoint,
  validateOpenAiBaseUrl,
} from '../utils/jarvisLogic';
import {
  fetchProviderModels,
  testApiConnection,
} from '../services/jarvisApi';

interface SettingsModalProps {
  isOpen: boolean;
  authToken: string;
  customServerConfigured: boolean;
  kiroServerConfigured: boolean;
  nvidiaServerKeyConfigured: boolean;
  openaiServerKeyConfigured: boolean;
  initialProviderFocus?: ApiProvider;
  settings: AssistantSettings;
  onClose: () => void;
  onSave: (
    nextSettings: AssistantSettings,
    testResult?: ConnectionTestResult,
  ) => void;
}

const PROVIDER_TABS: Array<{ id: ApiProvider; label: string }> = [
  { id: 'custom', label: 'Token Shop' },
  { id: 'kiro', label: 'Kiro IA' },
  { id: 'nvidia', label: 'NVIDIA NIM' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'gemini', label: 'Gemini' },
];

export function SettingsModal({
  isOpen,
  authToken,
  customServerConfigured,
  kiroServerConfigured,
  nvidiaServerKeyConfigured,
  openaiServerKeyConfigured,
  initialProviderFocus,
  settings,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AssistantSettings>(settings);
  const [showCustomKey, setShowCustomKey] = useState(false);
  const [showKiroKey, setShowKiroKey] = useState(false);
  const [showNvidiaKey, setShowNvidiaKey] = useState(false);
  const [showOpenAiKey, setShowOpenAiKey] = useState(false);

  const [manualCustomModelInput, setManualCustomModelInput] = useState('');
  const [manualKiroModelInput, setManualKiroModelInput] = useState('');

  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [fetchFeedback, setFetchFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(
        initialProviderFocus
          ? { ...settings, provider: initialProviderFocus }
          : settings,
      );
      setTestResult(null);
      setValidationError(null);
      setFetchFeedback(null);
      setManualCustomModelInput('');
      setManualKiroModelInput('');
      setShowCustomKey(false);
      setShowKiroKey(false);
      setShowNvidiaKey(false);
      setShowOpenAiKey(false);
    }
  }, [isOpen, initialProviderFocus, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const customCatalog = useMemo(
    () =>
      mergeModelCatalog(CUSTOM_GATEWAY_PRESET_MODELS, draft.customModelsList),
    [draft.customModelsList],
  );

  const kiroCatalog = useMemo(
    () => mergeModelCatalog(KIRO_PRESET_MODELS, draft.kiroModelsList),
    [draft.kiroModelsList],
  );

  const customGrouped = useMemo(
    () => groupModelsByFamily(customCatalog),
    [customCatalog],
  );

  const kiroGrouped = useMemo(
    () => groupModelsByFamily(kiroCatalog),
    [kiroCatalog],
  );

  if (!isOpen) return null;

  const setProvider = (provider: ApiProvider) => {
    setDraft((prev) => ({ ...prev, provider }));
    setTestResult(null);
    setValidationError(null);
    setFetchFeedback(null);
  };

  const handleAddManualModel = (target: 'custom' | 'kiro') => {
    const raw =
      target === 'custom'
        ? manualCustomModelInput.trim()
        : manualKiroModelInput.trim();
    if (!raw) return;

    const entry: ModelCatalogEntry = {
      id: raw,
      label: raw,
      family: inferModelFamily(raw),
      isCustom: true,
    };

    if (target === 'custom') {
      const nextList = normalizeFetchedModels(
        [],
        [...draft.customModelsList.filter((m) => m.id !== raw), entry],
      );
      setDraft((prev) => ({
        ...prev,
        customModel: raw,
        customModelsList: nextList,
      }));
      setManualCustomModelInput('');
      setFetchFeedback({
        type: 'success',
        text: `Modelo "${raw}" adicionado e selecionado.`,
      });
    } else {
      const nextList = normalizeFetchedModels(
        [],
        [...draft.kiroModelsList.filter((m) => m.id !== raw), entry],
      );
      setDraft((prev) => ({
        ...prev,
        kiroModel: raw,
        kiroModelsList: nextList,
      }));
      setManualKiroModelInput('');
      setFetchFeedback({
        type: 'success',
        text: `Modelo "${raw}" adicionado ao catálogo Kiro IA.`,
      });
    }
    setValidationError(null);
  };

  const handleRemoveManualModel = (target: 'custom' | 'kiro', modelId: string) => {
    if (target === 'custom') {
      setDraft((prev) => ({
        ...prev,
        customModelsList: prev.customModelsList.filter((m) => m.id !== modelId),
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        kiroModelsList: prev.kiroModelsList.filter((m) => m.id !== modelId),
      }));
    }
  };

  const handleFetchModels = async (target: 'custom' | 'kiro') => {
    setValidationError(null);
    setFetchFeedback(null);

    const baseUrl =
      target === 'custom'
        ? draft.customBaseUrl.trim() || DEFAULT_CUSTOM_BASE_URL
        : draft.kiroBaseUrl.trim();
    const apiKey = target === 'custom' ? draft.customApiKey : draft.kiroApiKey;
    const serverReady =
      target === 'custom' ? customServerConfigured : kiroServerConfigured;

    if (!serverReady) {
      const check = validateExternalAiBaseUrl(baseUrl);
      if (!check.valid) {
        setFetchFeedback({
          type: 'error',
          text:
            check.error ||
            'Informe uma URL base HTTPS válida antes de buscar os modelos.',
        });
        return;
      }
      if (!apiKey.trim()) {
        setFetchFeedback({
          type: 'error',
          text: 'Informe a chave de API para consultar o endpoint /models.',
        });
        return;
      }
    }

    setIsFetchingModels(true);
    try {
      const result = await fetchProviderModels(
        {
          provider: target,
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
        },
        authToken,
      );

      if (result.models.length === 0) {
        setFetchFeedback({
          type: 'error',
          text: 'O servidor respondeu, mas nenhum modelo foi retornado em /models. Você pode adicionar o modelo manualmente abaixo.',
        });
        return;
      }

      if (target === 'custom') {
        const manualExisting = draft.customModelsList.filter((m) => m.isCustom);
        const merged = normalizeFetchedModels(
          result.models.map((m) => m.id),
          manualExisting,
        );
        setDraft((prev) => ({
          ...prev,
          customModelsList: merged,
          customModel: merged.some((m) => m.id === prev.customModel)
            ? prev.customModel
            : merged[0].id,
        }));
      } else {
        const manualExisting = draft.kiroModelsList.filter((m) => m.isCustom);
        const merged = normalizeFetchedModels(
          result.models.map((m) => m.id),
          manualExisting,
        );
        setDraft((prev) => ({
          ...prev,
          kiroModelsList: merged,
          kiroModel: merged.some((m) => m.id === prev.kiroModel)
            ? prev.kiroModel
            : merged[0].id,
        }));
      }

      setFetchFeedback({
        type: 'success',
        text: `${result.count} modelos carregados com sucesso da API.`,
      });
    } catch (error) {
      setFetchFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Falha ao buscar modelos na URL base informada.',
      });
    } finally {
      setIsFetchingModels(false);
    }
  };

  const validateCurrentProvider = (requireKey: boolean): string | null => {
    if (draft.provider === 'custom') {
      const effectiveUrl = draft.customBaseUrl.trim() || DEFAULT_CUSTOM_BASE_URL;
      const check = validateExternalAiBaseUrl(effectiveUrl);
      if (!check.valid) return check.error || 'URL base inválida.';
      if (
        requireKey &&
        !customServerConfigured &&
        !draft.customApiKey.trim()
      ) {
        return 'Informe a chave de API ou configure CUSTOM_AI_API_KEY em Settings > Secrets.';
      }
      if (!draft.customModel.trim()) {
        return 'Selecione ou adicione um modelo para a URL base principal.';
      }
      return null;
    }

    if (draft.provider === 'kiro') {
      if (draft.kiroBaseUrl.trim()) {
        const check = validateExternalAiBaseUrl(draft.kiroBaseUrl);
        if (!check.valid) return check.error || 'URL base da Kiro IA inválida.';
      }
      if (
        requireKey &&
        !kiroServerConfigured &&
        !draft.kiroBaseUrl.trim() &&
        !draft.kiroFallbackToLocalProviders
      ) {
        return 'Informe a URL base e a chave da Kiro IA ou ative o roteamento pelas integrações locais.';
      }
      return null;
    }

    if (draft.provider === 'nvidia') {
      if (
        requireKey &&
        !nvidiaServerKeyConfigured &&
        !draft.nvidiaApiKey.trim()
      ) {
        return 'Informe a chave da API NVIDIA abaixo ou configure NVIDIA_API_KEY em Settings > Secrets.';
      }
      const endpointCheck = validateNvidiaEndpoint(draft.nvidiaEndpoint);
      if (!endpointCheck.valid) {
        return endpointCheck.error || 'URL do endpoint NVIDIA inválida.';
      }
      if (draft.nvidiaModel === 'custom' && !draft.customNvidiaModel.trim()) {
        return 'Informe o identificador do modelo NVIDIA personalizado.';
      }
      return null;
    }

    if (draft.provider === 'openai') {
      if (
        requireKey &&
        !openaiServerKeyConfigured &&
        !draft.openaiApiKey.trim()
      ) {
        return 'Informe a chave da API OpenAI abaixo ou configure OPENAI_API_KEY em Settings > Secrets.';
      }
      const baseCheck = validateOpenAiBaseUrl(draft.openaiBaseUrl);
      if (!baseCheck.valid) {
        return baseCheck.error || 'URL base da OpenAI inválida.';
      }
      if (draft.openaiModel === 'custom' && !draft.customOpenaiModel.trim()) {
        return 'Informe o identificador do modelo OpenAI personalizado.';
      }
      return null;
    }

    return null;
  };

  const handleTestConnection = async () => {
    setValidationError(null);
    setTestResult(null);

    const err = validateCurrentProvider(true);
    if (err) {
      setValidationError(err);
      return;
    }

    setIsTesting(true);
    try {
      const result = await testApiConnection(draft, authToken);
      setTestResult(result);
    } catch (error) {
      setTestResult({
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : 'Falha ao testar conexão com o servidor.',
        provider: draft.provider,
        model: resolveActiveModel(draft),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    setValidationError(null);
    const err = validateCurrentProvider(false);
    if (err) {
      setValidationError(err);
      return;
    }

    onSave(
      {
        ...draft,
        customBaseUrl: draft.customBaseUrl.trim() || DEFAULT_CUSTOM_BASE_URL,
        kiroBaseUrl: draft.kiroBaseUrl.trim(),
        nvidiaEndpoint:
          draft.nvidiaEndpoint.trim() || DEFAULT_NVIDIA_ENDPOINT,
        openaiBaseUrl:
          draft.openaiBaseUrl.trim() || DEFAULT_OPENAI_BASE_URL,
        userDisplayName: draft.userDisplayName.trim(),
      },
      testResult || undefined,
    );
    onClose();
  };

  const customManualModels = draft.customModelsList.filter((m) => m.isCustom);
  const kiroManualModels = draft.kiroModelsList.filter((m) => m.isCustom);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0B1220] border border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-slate-800/90">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold text-white"
            >
              Configurações do Assistente
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Defina a URL base principal, Kiro IA com roteamento, modelos (Claude, ChatGPT e outros) e voz proativa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Provider selector */}
          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-slate-200">
              IA Principal (Conversas e Roteamento)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#070C16] border border-slate-800/90">
              {PROVIDER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProvider(tab.id)}
                  aria-pressed={draft.provider === tab.id}
                  className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    draft.provider === tab.id
                      ? 'bg-cyan-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Custom Base URL Gateway */}
          {draft.provider === 'custom' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="custom-base-url"
                  className="block text-sm font-medium text-slate-200"
                >
                  {customServerConfigured
                    ? 'URL Base da API Principal (opcional — já definida no servidor)'
                    : 'URL Base da API Principal'}
                </label>
                <input
                  id="custom-base-url"
                  type="url"
                  placeholder={DEFAULT_CUSTOM_BASE_URL}
                  value={draft.customBaseUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      customBaseUrl: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Pré-configurada com{' '}
                    <code className="font-mono text-slate-300">
                      {DEFAULT_CUSTOM_BASE_URL}
                    </code>{' '}
                    (compatível com gateways OpenAI e Anthropic).
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    <a
                      href="https://token-shop.online/check"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 hover:underline"
                    >
                      <span>Consultar saldo</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                    <a
                      href="https://token-shop.online/docs"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 hover:underline"
                    >
                      <span>Guia</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                    <a
                      href="https://www.youtube.com/watch?v=7OBZRKR_qwA"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 hover:underline"
                    >
                      <span>Tutorial</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="custom-api-key"
                  className="block text-sm font-medium text-slate-200"
                >
                  {customServerConfigured
                    ? 'Chave de API (opcional — já configurada no servidor)'
                    : 'Chave de API'}
                </label>
                <div className="relative">
                  <input
                    id="custom-api-key"
                    type={showCustomKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder={
                      customServerConfigured
                        ? 'Usando CUSTOM_AI_API_KEY do servidor (deixe vazio ou sobrescreva)'
                        : 'sk-...'
                    }
                    value={draft.customApiKey}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        customApiKey: e.target.value,
                      }));
                      setValidationError(null);
                      setTestResult(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 pl-3.5 pr-11 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCustomKey((prev) => !prev)}
                    aria-label={
                      showCustomKey
                        ? 'Ocultar chave da URL base'
                        : 'Mostrar chave da URL base'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showCustomKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Model selection + Live discovery */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="custom-model-select"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Modelo selecionado (Claude, ChatGPT e outros)
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleFetchModels('custom')}
                    disabled={isFetchingModels}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 text-xs font-medium text-cyan-300 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isFetchingModels ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isFetchingModels ? 'Buscando...' : 'Buscar Modelos'}
                    </span>
                  </button>
                </div>

                <select
                  id="custom-model-select"
                  value={draft.customModel}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      customModel: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                >
                  {customGrouped.map((group) => (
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
                          {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Manual model addition */}
              <div className="space-y-2">
                <label
                  htmlFor="custom-manual-model"
                  className="block text-xs font-medium text-slate-300"
                >
                  Adicionar modelo manualmente
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="custom-manual-model"
                    type="text"
                    placeholder="ex: claude-sonnet-4-20250514 ou gpt-4.1"
                    value={manualCustomModelInput}
                    onChange={(e) => setManualCustomModelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualModel('custom');
                      }
                    }}
                    className="flex-1 min-w-0 rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddManualModel('custom')}
                    disabled={!manualCustomModelInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 hover:border-cyan-400/60 bg-[#0E1729] px-3.5 py-2 text-xs font-medium text-slate-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Adicionar</span>
                  </button>
                </div>

                {customManualModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {customManualModels.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E182B] border border-slate-700/80 px-2.5 py-1 text-[11px] font-mono text-slate-200"
                      >
                        <span>{m.id}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveManualModel('custom', m.id)}
                          aria-label={`Remover modelo ${m.id}`}
                          className="text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {fetchFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                    fetchFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  }`}
                >
                  {fetchFeedback.type === 'success' ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span>{fetchFeedback.text}</span>
                </div>
              )}

              <div className="rounded-xl bg-amber-500/8 border border-amber-500/25 p-3.5 flex items-start gap-2.5 text-xs text-amber-200/90">
                <ShieldAlert
                  aria-hidden="true"
                  className="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
                />
                <p className="leading-relaxed">
                  A URL base padrão já está definida como{' '}
                  <code className="font-mono">{DEFAULT_CUSTOM_BASE_URL}</code>. Para manter sua chave segura no servidor, salve-a como{' '}
                  <code className="font-mono">CUSTOM_AI_API_KEY</code> em{' '}
                  <strong>Settings &gt; Secrets</strong>.
                </p>
              </div>
            </div>
          )}

          {/* 2. Kiro IA + Intelligent Routing */}
          {draft.provider === 'kiro' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0D1629] border border-cyan-500/30 p-3.5 flex items-start gap-2.5 text-xs text-slate-200">
                <Route
                  aria-hidden="true"
                  className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5"
                />
                <p className="leading-relaxed">
                  <strong>Kiro IA como roteador principal:</strong> conecte seu endpoint da Kiro IA ou deixe o roteamento escolher automaticamente entre seus modelos configurados (Claude para código/arquitetura, ChatGPT ou outros para conversa e produtividade).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="kiro-base-url"
                    className="block text-sm font-medium text-slate-200"
                  >
                    URL Base Kiro IA (opcional)
                  </label>
                  <input
                    id="kiro-base-url"
                    type="url"
                    placeholder="https://api.kiro.dev/v1"
                    value={draft.kiroBaseUrl}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        kiroBaseUrl: e.target.value,
                      }));
                      setValidationError(null);
                      setTestResult(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="kiro-api-key"
                    className="block text-sm font-medium text-slate-200"
                  >
                    {kiroServerConfigured
                      ? 'Chave Kiro IA (no servidor)'
                      : 'Chave API Kiro IA'}
                  </label>
                  <div className="relative">
                    <input
                      id="kiro-api-key"
                      type={showKiroKey ? 'text' : 'password'}
                      autoComplete="off"
                      placeholder={
                        kiroServerConfigured
                          ? 'Usando KIRO_API_KEY do servidor'
                          : 'kiro-...'
                      }
                      value={draft.kiroApiKey}
                      onChange={(e) => {
                        setDraft((prev) => ({
                          ...prev,
                          kiroApiKey: e.target.value,
                        }));
                        setValidationError(null);
                        setTestResult(null);
                      }}
                      className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 pl-3.5 pr-10 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKiroKey((prev) => !prev)}
                      aria-label={
                        showKiroKey
                          ? 'Ocultar chave Kiro IA'
                          : 'Mostrar chave Kiro IA'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showKiroKey ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Routing mode selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    Modo de Roteamento Kiro IA
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleFetchModels('kiro')}
                    disabled={isFetchingModels}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-2.5 py-1.5 text-xs font-medium text-cyan-300 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isFetchingModels ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isFetchingModels ? 'Buscando...' : 'Buscar Modelos'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070C16] border border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, kiroRoutingMode: 'auto' }))
                    }
                    aria-pressed={draft.kiroRoutingMode === 'auto'}
                    className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      draft.kiroRoutingMode === 'auto'
                        ? 'bg-cyan-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Roteamento automático por tarefa
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        kiroRoutingMode: 'manual',
                      }))
                    }
                    aria-pressed={draft.kiroRoutingMode === 'manual'}
                    className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      draft.kiroRoutingMode === 'manual'
                        ? 'bg-cyan-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Modelo fixo Kiro IA
                  </button>
                </div>
              </div>

              {draft.kiroRoutingMode === 'auto' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="kiro-code-model"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Rota técnica (Código / Arquitetura)
                    </label>
                    <select
                      id="kiro-code-model"
                      value={draft.kiroCodeModel}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          kiroCodeModel: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                    >
                      {kiroGrouped.map((group) => (
                        <optgroup
                          key={group.family}
                          label={group.family}
                          className="bg-[#0B1220]"
                        >
                          {group.items.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              className="bg-[#0B1220]"
                            >
                              {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="kiro-general-model"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Rota conversacional (Chat / Produtividade)
                    </label>
                    <select
                      id="kiro-general-model"
                      value={draft.kiroGeneralModel}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          kiroGeneralModel: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                    >
                      {kiroGrouped.map((group) => (
                        <optgroup
                          key={group.family}
                          label={group.family}
                          className="bg-[#0B1220]"
                        >
                          {group.items.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              className="bg-[#0B1220]"
                            >
                              {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label
                    htmlFor="kiro-fixed-model"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Modelo fixo da Kiro IA
                  </label>
                  <select
                    id="kiro-fixed-model"
                    value={draft.kiroModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        kiroModel: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {kiroGrouped.map((group) => (
                      <optgroup
                        key={group.family}
                        label={group.family}
                        className="bg-[#0B1220]"
                      >
                        {group.items.map((m) => (
                          <option
                            key={m.id}
                            value={m.id}
                            className="bg-[#0B1220]"
                          >
                            {m.label === m.id ? m.id : `${m.label} (${m.id})`}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}

              {/* Manual model add for Kiro */}
              <div className="space-y-2">
                <label
                  htmlFor="kiro-manual-model"
                  className="block text-xs font-medium text-slate-300"
                >
                  Adicionar modelo Kiro IA manualmente
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="kiro-manual-model"
                    type="text"
                    placeholder="ex: claude-sonnet-4 ou kiro-auto"
                    value={manualKiroModelInput}
                    onChange={(e) => setManualKiroModelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddManualModel('kiro');
                      }
                    }}
                    className="flex-1 min-w-0 rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddManualModel('kiro')}
                    disabled={!manualKiroModelInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 hover:border-cyan-400/60 bg-[#0E1729] px-3.5 py-2 text-xs font-medium text-slate-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Adicionar</span>
                  </button>
                </div>

                {kiroManualModels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {kiroManualModels.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E182B] border border-slate-700/80 px-2.5 py-1 text-[11px] font-mono text-slate-200"
                      >
                        <span>{m.id}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveManualModel('kiro', m.id)}
                          aria-label={`Remover modelo ${m.id}`}
                          className="text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-start justify-between gap-4 rounded-xl bg-[#070C16] border border-slate-800/90 p-3.5 cursor-pointer">
                <div className="space-y-0.5">
                  <span className="block text-xs font-medium text-slate-200">
                    Rotear para integrações configuradas automaticamente
                  </span>
                  <span className="block text-[11px] text-slate-400 leading-relaxed">
                    Quando a URL/chave dedicada da Kiro IA não estiver preenchida, direciona automaticamente para URL Base, OpenAI, NVIDIA NIM ou Gemini conforme o modelo escolhido.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.kiroFallbackToLocalProviders}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      kiroFallbackToLocalProviders: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-cyan-400 rounded mt-0.5 cursor-pointer"
                />
              </label>

              {fetchFeedback && (
                <div
                  role="status"
                  className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${
                    fetchFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  }`}
                >
                  {fetchFeedback.type === 'success' ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span>{fetchFeedback.text}</span>
                </div>
              )}
            </div>
          )}

          {/* 3. Gemini */}
          {draft.provider === 'gemini' && (
            <div className="rounded-xl bg-[#0E182B] border border-slate-800 p-4 space-y-1.5">
              <p className="text-sm font-medium text-slate-100">
                Gemini ativo diretamente pelo servidor
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Utiliza o modelo{' '}
                <code className="font-mono text-cyan-300">
                  {GEMINI_DEFAULT_MODEL}
                </code>{' '}
                diretamente pelo backend seguro da aplicação.
              </p>
            </div>
          )}

          {/* 4. NVIDIA NIM */}
          {draft.provider === 'nvidia' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="nvidia-api-key"
                  className="block text-sm font-medium text-slate-200"
                >
                  {nvidiaServerKeyConfigured
                    ? 'Chave API da NVIDIA (opcional — já configurada no servidor)'
                    : 'Chave API da NVIDIA'}
                </label>
                <div className="relative">
                  <input
                    id="nvidia-api-key"
                    type={showNvidiaKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder={
                      nvidiaServerKeyConfigured
                        ? 'Usando NVIDIA_API_KEY do servidor (deixe vazio ou sobrescreva)'
                        : 'nvapi-...'
                    }
                    value={draft.nvidiaApiKey}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        nvidiaApiKey: e.target.value,
                      }));
                      setValidationError(null);
                      setTestResult(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 pl-3.5 pr-11 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNvidiaKey((prev) => !prev)}
                    aria-label={
                      showNvidiaKey
                        ? 'Ocultar chave API da NVIDIA'
                        : 'Mostrar chave API da NVIDIA'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showNvidiaKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="nvidia-endpoint"
                  className="block text-sm font-medium text-slate-200"
                >
                  URL do endpoint NVIDIA (opcional)
                </label>
                <input
                  id="nvidia-endpoint"
                  type="url"
                  placeholder={DEFAULT_NVIDIA_ENDPOINT}
                  value={draft.nvidiaEndpoint}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      nvidiaEndpoint: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="nvidia-model"
                  className="block text-sm font-medium text-slate-200"
                >
                  Modelo disponível (NVIDIA NIM)
                </label>
                <select
                  id="nvidia-model"
                  value={draft.nvidiaModel}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      nvidiaModel: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                >
                  {NVIDIA_PRESET_MODELS.map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                      className="bg-[#0B1220] text-slate-100"
                    >
                      {model.label} ({model.id})
                    </option>
                  ))}
                </select>
              </div>

              {draft.nvidiaModel === 'custom' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="nvidia-custom-model"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Identificador do modelo personalizado
                  </label>
                  <input
                    id="nvidia-custom-model"
                    type="text"
                    placeholder="ex: nvidia/nemotron-3.5-super-vl-120b-a12b"
                    value={draft.customNvidiaModel}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        customNvidiaModel: e.target.value,
                      }));
                      setValidationError(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>
              )}
            </div>
          )}

          {/* 5. OpenAI */}
          {draft.provider === 'openai' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="openai-api-key"
                  className="block text-sm font-medium text-slate-200"
                >
                  {openaiServerKeyConfigured
                    ? 'Chave API da OpenAI (opcional — já configurada no servidor)'
                    : 'Chave API da OpenAI'}
                </label>
                <div className="relative">
                  <input
                    id="openai-api-key"
                    type={showOpenAiKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder={
                      openaiServerKeyConfigured
                        ? 'Usando OPENAI_API_KEY do servidor (deixe vazio ou sobrescreva)'
                        : 'sk-proj-...'
                    }
                    value={draft.openaiApiKey}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        openaiApiKey: e.target.value,
                      }));
                      setValidationError(null);
                      setTestResult(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 pl-3.5 pr-11 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOpenAiKey((prev) => !prev)}
                    aria-label={
                      showOpenAiKey
                        ? 'Ocultar chave API da OpenAI'
                        : 'Mostrar chave API da OpenAI'
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showOpenAiKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="openai-base-url"
                  className="block text-sm font-medium text-slate-200"
                >
                  URL base da API OpenAI (opcional)
                </label>
                <input
                  id="openai-base-url"
                  type="url"
                  placeholder={DEFAULT_OPENAI_BASE_URL}
                  value={draft.openaiBaseUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      openaiBaseUrl: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="openai-chat-model"
                  className="block text-sm font-medium text-slate-200"
                >
                  Modelo ChatGPT (Conversas)
                </label>
                <select
                  id="openai-chat-model"
                  value={draft.openaiModel}
                  onChange={(e) => {
                    setDraft((prev) => ({
                      ...prev,
                      openaiModel: e.target.value,
                    }));
                    setValidationError(null);
                    setTestResult(null);
                  }}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                >
                  {OPENAI_CHAT_MODELS.map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                      className="bg-[#0B1220] text-slate-100"
                    >
                      {model.label} ({model.id})
                    </option>
                  ))}
                </select>
              </div>

              {draft.openaiModel === 'custom' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="openai-custom-model"
                    className="block text-sm font-medium text-slate-200"
                  >
                    Modelo OpenAI personalizado
                  </label>
                  <input
                    id="openai-custom-model"
                    type="text"
                    placeholder="ex: gpt-4.1"
                    value={draft.customOpenaiModel}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        customOpenaiModel: e.target.value,
                      }));
                      setValidationError(null);
                    }}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="openai-image-model"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Modelo padrão de Imagens
                  </label>
                  <select
                    id="openai-image-model"
                    value={draft.openaiImageModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        openaiImageModel: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {OPENAI_IMAGE_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#0B1220]">
                        {m.label} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="openai-video-model"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Modelo padrão de Vídeos
                  </label>
                  <select
                    id="openai-video-model"
                    value={draft.openaiVideoModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        openaiVideoModel: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {OPENAI_VIDEO_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#0B1220]">
                        {m.label} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Voice & Proactive Greeting preferences */}
          <div className="pt-4 border-t border-slate-800/80 space-y-4">
            <h3 className="text-sm font-medium text-slate-200">
              Saudação Proativa e Síntese de Voz
            </h3>

            <div className="space-y-1.5">
              <label
                htmlFor="user-display-name"
                className="block text-xs font-medium text-slate-300"
              >
                Como o JARVIS deve te chamar na saudação
              </label>
              <input
                id="user-display-name"
                type="text"
                placeholder="ex: Philipe"
                value={draft.userDisplayName}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    userDisplayName: e.target.value,
                  }))
                }
                className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm text-slate-200">
                  Saudar com voz ao entrar no painel
                </span>
                <span className="block text-xs text-slate-400">
                  Fala “Olá, bom dia, seja bem-vindo” com seu nome e pergunta o que deseja fazer.
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.proactiveGreeting}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    proactiveGreeting: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-cyan-400 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="block text-sm text-slate-200">
                  Reproduzir respostas por voz automaticamente
                </span>
                <span className="block text-xs text-slate-400">
                  Sincroniza o cérebro de partículas com a fala do JARVIS.
                </span>
              </div>
              <input
                type="checkbox"
                checked={draft.autoSpeak}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, autoSpeak: e.target.checked }))
                }
                className="h-4 w-4 accent-cyan-400 rounded cursor-pointer"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="voice-rate" className="text-slate-300">
                  Velocidade da fala
                </label>
                <span className="font-mono tabular-nums text-cyan-300">
                  {draft.voiceRate.toFixed(2)}x
                </span>
              </div>
              <input
                id="voice-rate"
                type="range"
                min="0.8"
                max="1.4"
                step="0.05"
                value={draft.voiceRate}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    voiceRate: Number(e.target.value),
                  }))
                }
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Validation & connection test feedback */}
          {validationError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-200"
            >
              <AlertCircle
                aria-hidden="true"
                className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
              />
              <span>{validationError}</span>
            </div>
          )}

          {testResult && (
            <div
              role="status"
              className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5"
                />
              ) : (
                <AlertCircle
                  aria-hidden="true"
                  className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
                />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-800/90 bg-[#080E1A]">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTesting}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 hover:border-cyan-400/60 bg-[#0E1729] hover:bg-[#13203A] px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isTesting ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-cyan-400" />
            ) : (
              <Wifi aria-hidden="true" className="h-4 w-4 text-cyan-400" />
            )}
            <span>{isTesting ? 'Testando...' : 'Testar Conexão'}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors whitespace-nowrap cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm px-5 py-2.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              Salvar Configurações
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
