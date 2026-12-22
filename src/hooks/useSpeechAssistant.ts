import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export interface UseSpeechAssistantOptions {
  language?: string;
  voiceRate?: number;
  onFinalTranscript: (text: string) => void;
}

export function useSpeechAssistant({
  language = 'pt-BR',
  voiceRate = 1.04,
  onFinalTranscript,
}: UseSpeechAssistantOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const pulseTimerRef = useRef<number | null>(null);
  const speakingFallbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onFinalTranscriptRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const recognitionSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const synthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const clearSpeakTimers = useCallback(() => {
    if (pulseTimerRef.current !== null) {
      window.clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (speakingFallbackTimerRef.current !== null) {
      window.clearTimeout(speakingFallbackTimerRef.current);
      speakingFallbackTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    clearSpeakTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel quirk
      }
    }
    setIsSpeaking(false);
    setAudioLevel(0);
  }, [clearSpeakTimers]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
    setAudioLevel(0);
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);
    stopSpeaking();

    if (!recognitionSupported) {
      setSpeechError(
        'Reconhecimento de voz indisponível neste navegador. Use Chrome ou Edge ou digite sua mensagem no chat.',
      );
      return;
    }

    const SpeechCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    } catch {
      // Ignore abort cleanup
    }

    const recognition = new SpeechCtor();
    recognition.lang = language;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalBuffer = '';

    recognition.onstart = () => {
      setIsListening(true);
      setInterimTranscript('');
      setAudioLevel(0.45);
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || '';
        if (result.isFinal) {
          finalBuffer += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      const preview = `${finalBuffer}${interim}`.trim();
      setInterimTranscript(preview);
      setAudioLevel(preview ? 0.85 : 0.4);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setSpeechError(
          'Permissão do microfone negada. Libere o acesso ao microfone no navegador para falar com JARVIS.',
        );
      } else if (event.error === 'no-speech') {
        setSpeechError('Nenhuma fala detectada. Tente falar mais próximo ao microfone.');
      } else if (event.error !== 'aborted') {
        setSpeechError(`Erro na captura de voz (${event.error}).`);
      }
      setIsListening(false);
      setAudioLevel(0);
    };

    recognition.onend = () => {
      setIsListening(false);
      setAudioLevel(0);
      const committed = finalBuffer.trim();
      setInterimTranscript('');
      if (committed) {
        onFinalTranscriptRef.current(committed);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setSpeechError('Não foi possível iniciar o microfone agora.');
      setIsListening(false);
    }
  }, [language, recognitionSupported, stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const speak = useCallback(
    (text: string) => {
      const cleanText = text
        .replace(/[*_`#>-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanText) return;

      stopSpeaking();

      const startSyntheticPulse = () => {
        setIsSpeaking(true);
        let tick = 0;
        pulseTimerRef.current = window.setInterval(() => {
          tick += 1;
          const wave = 0.45 + 0.55 * Math.abs(Math.sin(tick * 0.72));
          setAudioLevel(wave);
        }, 90);
      };

      if (!synthesisSupported) {
        // Still visually synchronize particle brain briefly when TTS isn't supported
        startSyntheticPulse();
        const approxMs = Math.min(5500, Math.max(1800, cleanText.length * 40));
        speakingFallbackTimerRef.current = window.setTimeout(() => {
          clearSpeakTimers();
          setIsSpeaking(false);
          setAudioLevel(0);
        }, approxMs);
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = language;
        utterance.rate = voiceRate;
        utterance.pitch = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const preferredVoice =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith('pt-br') &&
              /google|luciana|daniel|felipe|maria/i.test(v.name),
          ) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));

        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        let started = false;
        utterance.onstart = () => {
          started = true;
          startSyntheticPulse();
        };

        utterance.onboundary = () => {
          setAudioLevel(0.95);
        };

        utterance.onend = () => {
          clearSpeakTimers();
          setIsSpeaking(false);
          setAudioLevel(0);
        };

        utterance.onerror = () => {
          clearSpeakTimers();
          setIsSpeaking(false);
          setAudioLevel(0);
        };

        window.speechSynthesis.speak(utterance);

        // Headless browsers sometimes don't emit speechSynthesis.onstart; ensure visual sync still runs smoothly
        speakingFallbackTimerRef.current = window.setTimeout(() => {
          if (!started) {
            startSyntheticPulse();
            const durationMs = Math.min(
              4500,
              Math.max(1600, cleanText.length * 36),
            );
            speakingFallbackTimerRef.current = window.setTimeout(() => {
              clearSpeakTimers();
              setIsSpeaking(false);
              setAudioLevel(0);
            }, durationMs);
          }
        }, 320);
      } catch {
        clearSpeakTimers();
        setIsSpeaking(false);
        setAudioLevel(0);
      }
    },
    [clearSpeakTimers, language, stopSpeaking, synthesisSupported, voiceRate],
  );

  useEffect(() => {
    return () => {
      clearSpeakTimers();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [clearSpeakTimers]);

  return {
    isListening,
    isSpeaking,
    interimTranscript,
    speechError,
    audioLevel,
    recognitionSupported,
    synthesisSupported,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
    clearSpeechError: () => setSpeechError(null),
  };
}
