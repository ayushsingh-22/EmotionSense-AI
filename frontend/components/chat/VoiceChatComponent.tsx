'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Mic, MicOff, Volume2, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ToggleChip } from '@/components/ui/toggle-chip';
import { requestVoiceConsent } from '@/lib/voiceConsent';
import { wellbeing } from '@/lib/wellbeing';
import { toast } from '@/hooks/use-toast';
import { inDemo } from '@/lib/demoSession';
import { sendVoiceMessageStream, type VoiceAudioChunk } from '@/lib/api';

interface VoiceChatProps {
  userId: string;
  sessionId?: string;
  language?: string;
  onMessageReceived?: (response: Record<string, unknown>) => void;
  onError?: (error: string) => void;
  className?: string;
  disabled?: boolean;
  /**
   * Same gate text chat uses: returns an existing/new session id, or null if
   * blocked (e.g. no emergency contact on file yet). Voice chat must not
   * start recording or submit without going through this.
   */
  ensureSessionReady?: () => Promise<string | null>;
}

// Memoized component for better performance
const VoiceChatComponent = React.memo<VoiceChatProps>(({
  userId,
  sessionId,
  onMessageReceived,
  onError,
  className,
  disabled = false,
  ensureSessionReady,
}) => {
  // State
  const [isMounted, setIsMounted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [listeningDuration, setListeningDuration] = useState(0);
  const [audioResponseUrl, setAudioResponseUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  // AI reply text as it streams in via SSE, shown live before the audio is ready.
  const [streamingResponse, setStreamingResponse] = useState('');
  // Continuous "voice mode": once enabled, the mic auto-restarts after each
  // AI response finishes speaking, so the user never has to tap again.
  const [continuousMode, setContinuousMode] = useState(false);

  const handleError = useCallback((err: unknown, fallbackMessage: string) => {
    console.error(fallbackMessage, err);
    const message = err instanceof Error ? err.message : fallbackMessage;
    setError(message);
    onError?.(message);
    return message;
  }, [onError]);

  // Response type definitions - moved inline to avoid unused interface error

  // Type guard for response data (removed — not used)
  
  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  // Silence-detection (VAD) refs — analyse mic input while recording so we
  // can auto-stop a turn instead of requiring a manual tap.
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const hasSpokenRef = useRef(false);
  const continuousModeRef = useRef(false);
  // Sentence-level TTS chunks arrive out of order relative to playback speed
  // (network/TTS latency varies per chunk), so we buffer by index and only
  // ever play them back-to-back in order, starting well before the full
  // response/final audio is ready.
  const chunkQueueRef = useRef<Map<number, VoiceAudioChunk>>(new Map());
  const nextChunkIndexRef = useRef(0);
  const isPlayingChunkRef = useRef(false);
  // Barge-in: a separate mic stream/analyser opened only while AI audio is
  // playing, so the user can start talking over the response and have it
  // stop immediately — like ChatGPT voice mode's interrupt behavior. Kept
  // fully separate from the recording VAD above since the two run at
  // different times (never concurrently) but must not interfere with each
  // other's refs.
  const bargeInStreamRef = useRef<MediaStream | null>(null);
  const bargeInContextRef = useRef<AudioContext | null>(null);
  const bargeInAnalyserRef = useRef<AnalyserNode | null>(null);
  const bargeInRafRef = useRef<number | null>(null);

  useEffect(() => {
    continuousModeRef.current = continuousMode;
  }, [continuousMode]);

  // Silence thresholds. RMS is on a 0-1 scale from the analyser's time-domain
  // data; SILENCE_DURATION_MS is how long the user must be quiet before we
  // treat their turn as finished (mirrors ChatGPT voice mode's auto-send).
  const SILENCE_RMS_THRESHOLD = 0.02;
  const SILENCE_DURATION_MS = 1200;
  const MIN_SPEECH_DURATION_MS = 400;
  // Barge-in fires on the first loud-enough frame — no debounce — so the AI
  // stops talking as soon as the user starts, mirroring ChatGPT voice mode.
  // Threshold is a bit higher than the recording VAD's to avoid the AI's own
  // audio (picked up faintly via speakers/echo) from self-triggering a stop.
  const BARGE_IN_RMS_THRESHOLD = 0.05;

  const stopVoiceActivityDetection = useCallback(() => {
    if (vadRafRef.current !== null) {
      cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    silenceStartRef.current = null;
    hasSpokenRef.current = false;
  }, []);

  // Forward ref so the barge-in monitor (defined before stopAudioPlayback
  // and startListening exist) can call them once they're defined below.
  const stopAudioPlaybackRef = useRef<() => void>(() => {});

  const stopBargeInMonitor = useCallback(() => {
    if (bargeInRafRef.current !== null) {
      cancelAnimationFrame(bargeInRafRef.current);
      bargeInRafRef.current = null;
    }
    if (bargeInContextRef.current) {
      bargeInContextRef.current.close().catch(() => {});
      bargeInContextRef.current = null;
    }
    bargeInAnalyserRef.current = null;
    if (bargeInStreamRef.current) {
      bargeInStreamRef.current.getTracks().forEach(track => track.stop());
      bargeInStreamRef.current = null;
    }
  }, []);

  const startBargeInMonitor = useCallback(async () => {
    // Don't fight the recording VAD for the mic, don't open a second stream
    // if one's already monitoring (e.g. between back-to-back chunks), and
    // don't bother if this browser doesn't support AudioContext (barge-in
    // is a nice-to-have, not a hard requirement).
    if (mediaStreamRef.current || bargeInStreamRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      bargeInStreamRef.current = stream;

      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioContext = new AudioContextCtor();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      bargeInContextRef.current = audioContext;
      bargeInAnalyserRef.current = analyser;

      const data = new Float32Array(analyser.fftSize);

      const tick = () => {
        if (!bargeInAnalyserRef.current) return;
        bargeInAnalyserRef.current.getFloatTimeDomainData(data);

        let sumSquares = 0;
        for (let i = 0; i < data.length; i++) sumSquares += data[i] * data[i];
        const rms = Math.sqrt(sumSquares / data.length);

        if (rms > BARGE_IN_RMS_THRESHOLD) {
          // User started talking over the AI — stop playback immediately
          // and start a fresh recording turn, exactly like tapping the mic.
          stopBargeInMonitor();
          stopAudioPlaybackRef.current();
          startListeningRef.current();
          return;
        }

        bargeInRafRef.current = requestAnimationFrame(tick);
      };

      bargeInRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      // Barge-in is a UX enhancement, not a hard requirement.
      console.error('Failed to start barge-in monitor:', err);
    }
  }, [stopBargeInMonitor]);

  // Cleanup function
  const cleanup = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    stopVoiceActivityDetection();
    stopBargeInMonitor();
  };

  // Effects
  useEffect(() => {
    setIsMounted(true);
    return cleanup;
  }, []);

  // Fires only once all queued audio (every sentence chunk, or the single
  // fallback clip) has finished playing and the backend has confirmed no
  // more chunks are coming — not after each individual chunk.
  const onAllAudioFinished = useCallback(() => {
    if (continuousModeRef.current) {
      startListeningRef.current();
    }
  }, []);

  // Audio playback functions
  const stopAudioPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlayingAudio(false);
    }
    chunkQueueRef.current.clear();
    nextChunkIndexRef.current = 0;
    isPlayingChunkRef.current = false;
    streamDoneRef.current = false;
    stopBargeInMonitor();
  }, [stopBargeInMonitor]);

  useEffect(() => {
    stopAudioPlaybackRef.current = stopAudioPlayback;
  }, [stopAudioPlayback]);

  const playAudioResponse = useCallback(async (url: string) => {
    try {
      stopAudioPlayback(); // Stop any existing playback

      const audio = new Audio(url);
      audio.preload = 'auto'; // Preload audio data
      audioRef.current = audio;

      audio.onended = () => {
        setIsPlayingAudio(false);
        audioRef.current = null;
        onAllAudioFinished();
      };

      audio.onerror = (e) => {
        console.error('Audio playback error:', e);
        setIsPlayingAudio(false);
        audioRef.current = null;
        toast({
          title: "Audio Playback Failed",
          description: "Could not play the audio response. Please try again.",
          variant: "destructive",
        });
      };

      setIsPlayingAudio(true);
      await audio.play();
      void startBargeInMonitor();
    } catch (error) {
      handleError(error, 'Failed to play audio response');
      setIsPlayingAudio(false);
    }
  }, [stopAudioPlayback, handleError, onAllAudioFinished, startBargeInMonitor]);

  // Streaming-TTS chunk queue: plays sentence audio clips strictly in order
  // as soon as each becomes available, instead of waiting for the whole
  // response to finish. `streamDoneRef` tracks whether the backend has told
  // us no more chunks are coming, so we know when the *last* chunk's
  // onended should count as "AI finished speaking" for continuous mode.
  const streamDoneRef = useRef(false);
  const totalChunkCountRef = useRef<number | null>(null);

  const playNextQueuedChunk = useCallback(() => {
    const nextIndex = nextChunkIndexRef.current;
    const chunk = chunkQueueRef.current.get(nextIndex);

    if (!chunk) {
      isPlayingChunkRef.current = false;
      // No more chunks buffered right now. If the stream has finished and
      // this was the last expected chunk, the conversation turn is over.
      if (streamDoneRef.current && totalChunkCountRef.current !== null && nextIndex >= totalChunkCountRef.current) {
        setIsPlayingAudio(false);
        onAllAudioFinished();
      }
      return;
    }

    chunkQueueRef.current.delete(nextIndex);
    isPlayingChunkRef.current = true;
    setIsPlayingAudio(true);
    void startBargeInMonitor();

    const audio = new Audio(chunk.url);
    audio.preload = 'auto';
    audioRef.current = audio;

    audio.onended = () => {
      audioRef.current = null;
      nextChunkIndexRef.current = nextIndex + 1;
      playNextQueuedChunk();
    };

    audio.onerror = () => {
      console.error('[Voice diagnostic]', {stage:'audio_playback'});
      audioRef.current = null;
      nextChunkIndexRef.current = nextIndex + 1;
      playNextQueuedChunk();
    };

    audio.play().catch(() => {
      console.error('[Voice diagnostic]', {stage:'audio_playback'});
      audioRef.current = null;
      nextChunkIndexRef.current = nextIndex + 1;
      playNextQueuedChunk();
    });
  }, [onAllAudioFinished, startBargeInMonitor]);

  const enqueueAudioChunk = useCallback((chunk: VoiceAudioChunk) => {
    chunkQueueRef.current.set(chunk.index, chunk);
    if (!isPlayingChunkRef.current) {
      playNextQueuedChunk();
    }
  }, [playNextQueuedChunk]);

  const isButtonDisabled = useMemo(() =>
    disabled || isProcessing,
    [disabled, isProcessing]
  );

  // Forward refs so callbacks defined earlier in the file (VAD loop, audio
  // onended handler) can call functions that are declared further down.
  const stopListeningRef = useRef<() => void>(() => {});
  const startListeningRef = useRef<() => void>(() => {});

  const startVoiceActivityDetection = useCallback((stream: MediaStream) => {
    try {
      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioContext = new AudioContextCtor();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      silenceStartRef.current = null;
      hasSpokenRef.current = false;

      const data = new Float32Array(analyser.fftSize);
      const startedAt = Date.now();

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getFloatTimeDomainData(data);

        let sumSquares = 0;
        for (let i = 0; i < data.length; i++) sumSquares += data[i] * data[i];
        const rms = Math.sqrt(sumSquares / data.length);

        const now = Date.now();
        if (rms > SILENCE_RMS_THRESHOLD) {
          hasSpokenRef.current = true;
          silenceStartRef.current = null;
        } else if (hasSpokenRef.current && now - startedAt > MIN_SPEECH_DURATION_MS) {
          if (silenceStartRef.current === null) {
            silenceStartRef.current = now;
          } else if (now - silenceStartRef.current > SILENCE_DURATION_MS) {
            stopListeningRef.current();
            return;
          }
        }

        vadRafRef.current = requestAnimationFrame(tick);
      };

      vadRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      // VAD is a UX enhancement, not a hard requirement — if AudioContext
      // fails (unsupported browser, etc.) fall back to manual tap-to-stop.
      console.error('Failed to start voice activity detection:', err);
    }
  }, []);

  // Recording control functions - memoized for performance
  const startListening = useCallback(async () => {
    if (disabled) return;

    if (ensureSessionReady) {
      const ready = await ensureSessionReady();
      if (!ready) {
        // Blocked (e.g. no emergency contact on file) — ChatContext already
        // surfaces the required prompt; don't start recording.
        onError?.('emergency_contact_required');
        return;
      }
    }

    try {
      const { data } = await wellbeing.consents();
      if (!data.some(consent => consent.purpose === 'voice_processing' && consent.granted) && !await requestVoiceConsent()) return;
    } catch {
      setError('Could not check voice consent. Please try again.');
      return;
    }

    // Clear previous recording data
    audioChunksRef.current = [];
    setCurrentTranscript('');
    setError(null);
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const mediaRecorder = new MediaRecorder(stream, { mimeType });

      mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          console.log('🎙️ Audio chunk recorded:', event.data.size, 'bytes');
        }
      };
      
      mediaRecorder.onerror = (event: Event) => {
        console.error('MediaRecorder error:', event);
        setError('Recording error occurred');
        setIsListening(false);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(1000);
      setIsListening(true);
      setError(null);
      setCurrentTranscript('');
      setListeningDuration(0);

      durationIntervalRef.current = setInterval(() => {
        setListeningDuration((prev) => prev + 1);
      }, 1000);

      startVoiceActivityDetection(stream);
    } catch (error) {
      const err = error as { name?: string; message?: string };
      let errorMessage = 'Failed to start recording';

      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMessage = '🚫 Microphone access denied';
      } else if (err.name === 'NotFoundError') {
        errorMessage = 'No microphone found';
      }

      setError(errorMessage);
      if (onError) onError(errorMessage);
    }
  }, [disabled, onError, ensureSessionReady, startVoiceActivityDetection]);

  useEffect(() => {
    startListeningRef.current = () => { void startListening(); };
  }, [startListening]);

  // Voice message submission - memoized
  const submitVoiceMessage = useCallback(async () => {
    if (disabled || isProcessing || (!inDemo() && audioChunksRef.current.length === 0)) {
      console.log('Cannot submit: disabled:', disabled, 'processing:', isProcessing, 'chunks:', audioChunksRef.current.length);
      return;
    }
    
    setIsProcessing(true);
    setError(null);

    try {
      // Re-confirm right before sending — authoritative, avoids racing the
      // sessionId prop update from a startListening-time check.
      let resolvedSessionId = sessionId;
      if (ensureSessionReady) {
        const ready = await ensureSessionReady();
        if (!ready) {
          setIsProcessing(false);
          setCurrentTranscript('');
          onError?.('emergency_contact_required');
          return;
        }
        resolvedSessionId = ready;
      }

      setCurrentTranscript('Processing voice message...');
      setStreamingResponse('');
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });

      let accumulatedText = '';

      // Reset chunk-playback state for this new turn.
      chunkQueueRef.current.clear();
      nextChunkIndexRef.current = 0;
      isPlayingChunkRef.current = false;
      streamDoneRef.current = false;
      totalChunkCountRef.current = null;

      await sendVoiceMessageStream(audioBlob, userId, resolvedSessionId, {
        onTranscript: (text) => {
          setCurrentTranscript(text);
        },
        onToken: (text) => {
          accumulatedText += text;
          setStreamingResponse(accumulatedText);
        },
        onAudioChunk: (chunk) => {
          // Sentence audio ready — queue it for in-order playback right
          // away, rather than waiting for the full response.
          enqueueAudioChunk(chunk);
        },
        onDone: async (data) => {
          const chunks = data.audioChunks;
          if (Array.isArray(chunks) && chunks.length > 0) {
            // Chunked audio already streaming/queued via onAudioChunk — just
            // record how many chunks to expect so playNextQueuedChunk knows
            // when the last one has finished.
            totalChunkCountRef.current = chunks.length;
            streamDoneRef.current = true;
            if (!isPlayingChunkRef.current) {
              playNextQueuedChunk();
            }
          } else if (data.audio?.url) {
            // No chunked audio (e.g. all per-sentence TTS calls failed) —
            // fall back to the single full-response clip.
            setAudioResponseUrl(data.audio.url);
            await playAudioResponse(data.audio.url);
          } else {
            streamDoneRef.current = true;
            totalChunkCountRef.current = 0;
          }

          if (onMessageReceived) {
            onMessageReceived(data as unknown as Record<string, unknown>);
          }
        },
        onError: (message) => {
          throw new Error(message);
        },
      });
    } catch (err) {
      console.error('[Voice diagnostic]', {stage:'voice_request_failed'});
      const errorMessage = err instanceof Error ? err.message : 'Failed to submit voice message';

      setError(errorMessage);
      if (onError) onError(errorMessage);

      toast({
        title: "Voice Message Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setStreamingResponse('');
      setIsProcessing(false);
    }
  }, [disabled, isProcessing, userId, sessionId, onMessageReceived, onError, playAudioResponse, ensureSessionReady, enqueueAudioChunk, playNextQueuedChunk]);

  const stopListening = useCallback(async () => {
    try {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        setIsListening(false);
        return;
      }

      // Create a promise that resolves when recording is properly stopped
      return new Promise<void>((resolve, reject) => {
        const mediaRecorder = mediaRecorderRef.current!;
        
        const cleanup = () => {
          if (durationIntervalRef.current) {
            clearInterval(durationIntervalRef.current);
            durationIntervalRef.current = null;
          }

          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
            mediaStreamRef.current = null;
          }

          stopVoiceActivityDetection();
        };

        // Set up the stop handler
        mediaRecorder.onstop = async () => {
          try {
            cleanup();
            if (audioChunksRef.current.length > 0) {
              setCurrentTranscript('Processing voice message...');
              setIsListening(false);
              setIsProcessing(true);
              
              // Automatically submit voice message (includes transcription, emotion analysis, LLM response, and TTS)
              await submitVoiceMessage();
            } else {
              setCurrentTranscript('No audio recorded');
              setIsListening(false);
            }
            
            console.log('🎙️ Recording stopped and processed');
            resolve();
          } catch (error) {
            console.error('Error processing stopped recording:', error);
            setError('Failed to process recording');
            setIsListening(false);
            setIsProcessing(false);
            reject(error);
          }
        };

        mediaRecorder.onerror = (event) => {
          console.error('MediaRecorder error during stop:', event);
          cleanup();
          setError('Recording error occurred');
          setIsListening(false);
          reject(new Error('MediaRecorder stop failed'));
        };

        // Stop the recorder
        if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        } else {
          cleanup();
          setIsListening(false);
          resolve();
        }
      });
    } catch (error) {
      console.error('Error stopping recording:', error);
      setError('Failed to stop recording');
      setIsListening(false);
      setIsProcessing(false);
      throw error;
    }
  }, [submitVoiceMessage, stopVoiceActivityDetection]);

  useEffect(() => {
    stopListeningRef.current = () => { void stopListening(); };
  }, [stopListening]);

  const clearTranscript = useCallback(() => {
    setCurrentTranscript('');
    setError(null);
    if (isListening) {
      stopListening();
    }
  }, [isListening, stopListening]);

  // Don't render anything until mounted (avoid hydration issues)
  if (!isMounted) return null;

  return (
    <div aria-label="Voice recorder" role="group" className={cn("grid min-w-0 gap-3", className)}>
      {error && <p role="alert" className="rounded-lg bg-error-container p-3 text-body-sm text-on-error-container">{error}</p>}
      <div className="min-w-0 rounded-xl bg-surface-container-low p-3">
        <p role="status" className="text-body-sm text-on-surface-variant">
          {isListening ? "Listening" : isProcessing ? streamingResponse ? "Responding?" : "Processing?" : "Use the microphone to speak."}
        </p>
        {isListening && <span aria-hidden="true" className="tabular-nums">{listeningDuration}s</span>}
        {(streamingResponse || currentTranscript) && <p className="break-words whitespace-pre-wrap">{streamingResponse || currentTranscript}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {inDemo() && !isListening && (
          <Button type="button" disabled={disabled || isProcessing} onClick={submitVoiceMessage}>Try sample voice message</Button>
        )}
        <Button type="button" aria-label={isListening ? "Stop recording" : "Start recording"} data-talk-focus
          variant={isListening ? "danger" : "secondary"} onClick={isListening ? stopListening : startListening} disabled={isButtonDisabled}>
          {isListening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
          {isListening ? "Stop recording" : "Start recording"}
        </Button>
        {currentTranscript && !isListening && (
          <Button type="button" onClick={submitVoiceMessage} loading={isProcessing} disabled={disabled}>Send voice message</Button>
        )}
        {currentTranscript && !isListening && !isProcessing && (
          <IconButton label="Clear transcript" variant="outline" onClick={clearTranscript} disabled={disabled}><RotateCcw aria-hidden="true" /></IconButton>
        )}
        {audioResponseUrl && (
          <IconButton label={isPlayingAudio ? "Stop audio response" : "Play audio response"} variant="outline"
            onClick={isPlayingAudio ? stopAudioPlayback : () => playAudioResponse(audioResponseUrl)}><Volume2 aria-hidden="true" /></IconButton>
        )}
      </div>
      <ToggleChip pressed={continuousMode} disabled={disabled} onClick={() => setContinuousMode(value => !value)}
        className="justify-self-start" title="The microphone reopens automatically after each response.">Continuous voice mode</ToggleChip>
    </div>
  );
});

// Set display name for debugging
VoiceChatComponent.displayName = 'VoiceChatComponent';

export { VoiceChatComponent };
