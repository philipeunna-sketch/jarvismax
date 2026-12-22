import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Settings,
  Wand2,
} from 'lucide-react';
import type {
  AssistantSettings,
  GeneratedImageItem,
  VideoJobItem,
} from '../types/jarvis';
import {
  OPENAI_IMAGE_MODELS,
  OPENAI_VIDEO_MODELS,
  formatTimeLabel,
} from '../utils/jarvisLogic';
import {
  createOpenAiVideoJob,
  downloadOpenAiVideoBlobUrl,
  fetchOpenAiVideoStatus,
  generateOpenAiImage,
} from '../services/jarvisApi';

interface MediaStudioPanelProps {
  authToken: string;
  settings: AssistantSettings;
  openaiServerKeyConfigured: boolean;
  onBusyChange: (busy: boolean) => void;
  onSendImageToChat: (item: GeneratedImageItem) => void;
  onOpenOpenAiSettings: () => void;
}

const IMAGE_SIZES = [
  { id: '1024x1024', label: 'Quadrado (1024×1024)' },
  { id: '1536x1024', label: 'Paisagem (1536×1024)' },
  { id: '1024x1536', label: 'Retrato (1024×1536)' },
];

const VIDEO_SIZES = [
  { id: '1280x720', label: 'Horizontal HD (1280×720)' },
  { id: '720x1280', label: 'Vertical HD (720×1280)' },
  { id: '1920x1080', label: 'Full HD (1920×1080)' },
];

const VIDEO_DURATIONS = [
  { id: '4', label: '4 segundos' },
  { id: '8', label: '8 segundos' },
  { id: '12', label: '12 segundos' },
];

export function MediaStudioPanel({
  authToken,
  settings,
  openaiServerKeyConfigured,
  onBusyChange,
  onSendImageToChat,
  onOpenOpenAiSettings,
}: MediaStudioPanelProps) {
  const [studioTab, setStudioTab] = useState<'image' | 'video'>('image');

  // Image state
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageModel, setImageModel] = useState(settings.openaiImageModel);
  const [imageSize, setImageSize] = useState('1024x1024');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [images, setImages] = useState<GeneratedImageItem[]>([]);

  // Video state
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoModel, setVideoModel] = useState(settings.openaiVideoModel);
  const [videoSize, setVideoSize] = useState('1280x720');
  const [videoSeconds, setVideoSeconds] = useState('4');
  const [isCreatingVideo, setIsCreatingVideo] = useState(false);
  const [videos, setVideos] = useState<VideoJobItem[]>([]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const pollTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    setImageModel(settings.openaiImageModel);
    setVideoModel(settings.openaiVideoModel);
  }, [settings.openaiImageModel, settings.openaiVideoModel]);

  const hasActiveVideoJob = videos.some(
    (v) => v.status === 'queued' || v.status === 'in_progress',
  );

  useEffect(() => {
    onBusyChange(isGeneratingImage || isCreatingVideo || hasActiveVideoJob);
  }, [isGeneratingImage, isCreatingVideo, hasActiveVideoJob, onBusyChange]);

  useEffect(() => {
    const timers = pollTimersRef.current;
    const urls = blobUrlsRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const hasOpenAiKey =
    openaiServerKeyConfigured || Boolean(settings.openaiApiKey.trim());

  const handleGenerateImage = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = imagePrompt.trim();
    if (!cleaned || isGeneratingImage) return;

    setErrorMsg(null);
    setIsGeneratingImage(true);
    try {
      const result = await generateOpenAiImage(
        {
          prompt: cleaned,
          size: imageSize,
          model: imageModel,
        },
        settings,
        authToken,
      );

      const newItem: GeneratedImageItem = {
        id: `img_${Date.now()}`,
        prompt: cleaned,
        imageUrl: result.imageUrl,
        model: result.model,
        size: result.size,
        createdAt: new Date().toISOString(),
      };
      setImages((prev) => [newItem, ...prev]);
      setImagePrompt('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível gerar a imagem na OpenAI.',
      );
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const pollVideoUntilDone = (jobId: string) => {
    const scheduleNext = () => {
      const timerId = window.setTimeout(async () => {
        try {
          const statusRes = await fetchOpenAiVideoStatus(
            jobId,
            settings,
            authToken,
          );

          if (statusRes.status === 'completed') {
            pollTimersRef.current.delete(jobId);
            const blobUrl = await downloadOpenAiVideoBlobUrl(
              jobId,
              settings,
              authToken,
            );
            blobUrlsRef.current.push(blobUrl);
            setVideos((prev) =>
              prev.map((item) =>
                item.id === jobId
                  ? {
                      ...item,
                      status: 'completed',
                      progress: 100,
                      videoBlobUrl: blobUrl,
                    }
                  : item,
              ),
            );
            return;
          }

          if (statusRes.status === 'failed') {
            pollTimersRef.current.delete(jobId);
            setVideos((prev) =>
              prev.map((item) =>
                item.id === jobId
                  ? {
                      ...item,
                      status: 'failed',
                      error:
                        statusRes.error ||
                        'A OpenAI não conseguiu concluir a renderização deste vídeo.',
                    }
                  : item,
              ),
            );
            return;
          }

          setVideos((prev) =>
            prev.map((item) =>
              item.id === jobId
                ? {
                    ...item,
                    status: statusRes.status,
                    progress: statusRes.progress ?? item.progress,
                  }
                : item,
            ),
          );
          scheduleNext();
        } catch (error) {
          pollTimersRef.current.delete(jobId);
          setVideos((prev) =>
            prev.map((item) =>
              item.id === jobId
                ? {
                    ...item,
                    status: 'failed',
                    error:
                      error instanceof Error
                        ? error.message
                        : 'Erro ao acompanhar o status do vídeo.',
                  }
                : item,
            ),
          );
        }
      }, 4500);
      pollTimersRef.current.set(jobId, timerId);
    };

    scheduleNext();
  };

  const handleGenerateVideo = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = videoPrompt.trim();
    if (!cleaned || isCreatingVideo) return;

    setErrorMsg(null);
    setIsCreatingVideo(true);
    try {
      const job = await createOpenAiVideoJob(
        {
          prompt: cleaned,
          size: videoSize,
          seconds: videoSeconds,
          model: videoModel,
        },
        settings,
        authToken,
      );

      const newJob: VideoJobItem = {
        id: job.id,
        prompt: cleaned,
        model: job.model,
        size: job.size,
        seconds: job.seconds,
        status: job.status,
        progress: job.progress ?? 0,
        createdAt: new Date().toISOString(),
      };

      setVideos((prev) => [newJob, ...prev]);
      setVideoPrompt('');
      pollVideoUntilDone(job.id);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar a geração de vídeo na OpenAI.',
      );
    } finally {
      setIsCreatingVideo(false);
    }
  };

  return (
    <section
      aria-label="Estúdio de mídia OpenAI"
      className="flex flex-col h-full min-h-0 bg-[#09101E] border-t lg:border-t-0 lg:border-l border-slate-800/80"
    >
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800/80 shrink-0">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Estúdio OpenAI — Imagens e Vídeos
          </h2>
          <p className="text-xs text-slate-400">
            Gere imagens (GPT Image / DALL-E) e vídeos (Sora) com a API OpenAI.
          </p>
        </div>

        <div
          role="group"
          aria-label="Tipo de mídia"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#070C16] border border-slate-800"
        >
          <button
            type="button"
            onClick={() => {
              setStudioTab('image');
              setErrorMsg(null);
            }}
            aria-pressed={studioTab === 'image'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              studioTab === 'image'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ImageIcon aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Imagens</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStudioTab('video');
              setErrorMsg(null);
            }}
            aria-pressed={studioTab === 'video'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              studioTab === 'video'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Film aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Vídeos (Sora)</span>
          </button>
        </div>
      </div>

      {/* Main scrollable content */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 min-h-0">
        {!hasOpenAiKey && (
          <div className="rounded-xl bg-[#0E182B] border border-amber-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-lg">
              <p className="text-sm font-medium text-amber-200">
                Chave da API OpenAI necessária para o Estúdio
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Adicione <code className="font-mono text-cyan-300">OPENAI_API_KEY</code> em{' '}
                <strong>Settings &gt; Secrets</strong> ou insira sua chave na aba OpenAI em Configurações.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenOpenAiSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-400/10 hover:bg-cyan-400/20 px-3.5 py-2 text-xs font-medium text-cyan-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Configurar OpenAI</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start justify-between gap-3 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                aria-hidden="true"
                className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
              />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 hover:text-white shrink-0 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {studioTab === 'image' ? (
          <>
            <form
              onSubmit={handleGenerateImage}
              className="rounded-2xl bg-[#0C1526] border border-slate-800/90 p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="studio-image-prompt"
                  className="block text-sm font-medium text-slate-200"
                >
                  Descrição da imagem
                </label>
                <textarea
                  id="studio-image-prompt"
                  rows={3}
                  placeholder="Ex: Laboratório futurista de engenharia aeroespacial com iluminação azul fria e detalhamento cinematográfico..."
                  value={imagePrompt}
                  onChange={(e) => setImagePrompt(e.target.value)}
                  disabled={isGeneratingImage}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="studio-image-model"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Modelo de imagem
                  </label>
                  <select
                    id="studio-image-model"
                    value={imageModel}
                    onChange={(e) => setImageModel(e.target.value)}
                    disabled={isGeneratingImage}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {OPENAI_IMAGE_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#0B1220]">
                        {m.label} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="studio-image-size"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Resolução
                  </label>
                  <select
                    id="studio-image-size"
                    value={imageSize}
                    onChange={(e) => setImageSize(e.target.value)}
                    disabled={isGeneratingImage}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {IMAGE_SIZES.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#0B1220]">
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500">
                  Dica: no chat você também pode digitar{' '}
                  <code className="font-mono text-slate-300">/imagem descrição</code>
                </span>
                <button
                  type="submit"
                  disabled={isGeneratingImage || !imagePrompt.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm px-5 py-2.5 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                >
                  {isGeneratingImage ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>{isGeneratingImage ? 'Gerando...' : 'Gerar Imagem'}</span>
                </button>
              </div>
            </form>

            {/* Generated images gallery */}
            {images.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="font-display text-sm font-medium text-slate-300">
                  Nenhuma imagem gerada nesta sessão
                </p>
                <p className="text-xs text-slate-500">
                  Descreva o visual acima para criar imagens via API OpenAI.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {images.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl bg-[#0C1526] border border-slate-800/90 overflow-hidden flex flex-col"
                  >
                    <div className="bg-[#060A12] aspect-square w-full overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.prompt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-3">
                      <p className="text-xs text-slate-200 leading-relaxed line-clamp-3">
                        {item.prompt}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {item.model} · {item.size} · {formatTimeLabel(item.createdAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSendImageToChat(item)}
                            className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                          >
                            <MessageSquarePlus aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Chat</span>
                          </button>
                          <a
                            href={item.imageUrl}
                            download={`jarvis-${item.id}.png`}
                            className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white"
                          >
                            <Download aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>PNG</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <form
              onSubmit={handleGenerateVideo}
              className="rounded-2xl bg-[#0C1526] border border-slate-800/90 p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="studio-video-prompt"
                  className="block text-sm font-medium text-slate-200"
                >
                  Roteiro visual do vídeo (Sora)
                </label>
                <textarea
                  id="studio-video-prompt"
                  rows={3}
                  placeholder="Ex: Drone cinematográfico sobrevoando uma cidade futurista à beira-mar durante o pôr do sol, câmera suave..."
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  disabled={isCreatingVideo}
                  className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="studio-video-model"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Modelo Sora
                  </label>
                  <select
                    id="studio-video-model"
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    disabled={isCreatingVideo}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {OPENAI_VIDEO_MODELS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#0B1220]">
                        {m.label} ({m.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="studio-video-size"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Resolução
                  </label>
                  <select
                    id="studio-video-size"
                    value={videoSize}
                    onChange={(e) => setVideoSize(e.target.value)}
                    disabled={isCreatingVideo}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {VIDEO_SIZES.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#0B1220]">
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="studio-video-seconds"
                    className="block text-xs font-medium text-slate-400"
                  >
                    Duração
                  </label>
                  <select
                    id="studio-video-seconds"
                    value={videoSeconds}
                    onChange={(e) => setVideoSeconds(e.target.value)}
                    disabled={isCreatingVideo}
                    className="w-full rounded-xl bg-[#070C16] border border-slate-700/80 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {VIDEO_DURATIONS.map((d) => (
                      <option key={d.id} value={d.id} className="bg-[#0B1220]">
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500">
                  Renderização assíncrona — o progresso é atualizado automaticamente.
                </span>
                <button
                  type="submit"
                  disabled={isCreatingVideo || !videoPrompt.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm px-5 py-2.5 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                >
                  {isCreatingVideo ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  ) : (
                    <Film aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>{isCreatingVideo ? 'Enviando...' : 'Gerar Vídeo'}</span>
                </button>
              </div>
            </form>

            {videos.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="font-display text-sm font-medium text-slate-300">
                  Nenhum vídeo criado nesta sessão
                </p>
                <p className="text-xs text-slate-500">
                  Envie uma descrição acima para renderizar vídeos via Sora API.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {videos.map((job) => (
                  <article
                    key={job.id}
                    className="rounded-2xl bg-[#0C1526] border border-slate-800/90 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums text-slate-400">
                        {job.model} · {job.size} · {job.seconds}s · {formatTimeLabel(job.createdAt)}
                      </span>
                      <span
                        className={`font-medium ${
                          job.status === 'completed'
                            ? 'text-emerald-400'
                            : job.status === 'failed'
                              ? 'text-rose-400'
                              : 'text-cyan-300'
                        }`}
                      >
                        {job.status === 'completed'
                          ? 'Concluído'
                          : job.status === 'failed'
                            ? 'Falha na geração'
                            : job.status === 'queued'
                              ? 'Na fila...'
                              : `Renderizando${typeof job.progress === 'number' ? ` (${job.progress}%)` : '...'}`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed">
                      {job.prompt}
                    </p>

                    {job.status === 'completed' && job.videoBlobUrl ? (
                      <div className="space-y-2.5">
                        <video
                          controls
                          playsInline
                          src={job.videoBlobUrl}
                          className="w-full max-h-[360px] rounded-xl bg-black border border-slate-800"
                        />
                        <div className="flex justify-end">
                          <a
                            href={job.videoBlobUrl}
                            download={`jarvis-${job.id}.mp4`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 hover:border-cyan-400/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white transition-colors"
                          >
                            <Download aria-hidden="true" className="h-3.5 w-3.5 text-cyan-400" />
                            <span>Baixar MP4</span>
                          </a>
                        </div>
                      </div>
                    ) : job.status === 'failed' ? (
                      <p className="text-xs text-rose-300">
                        {job.error || 'Não foi possível concluir o vídeo.'}
                      </p>
                    ) : (
                      <div className="flex items-center gap-2.5 text-xs text-slate-400 py-2">
                        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-cyan-400" />
                        <span>
                          Aguardando renderização na OpenAI ({job.id})...
                        </span>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
