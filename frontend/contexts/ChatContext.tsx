'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { ChatMessage } from '@/lib/types';
import { useAuth } from '@/contexts/AuthContext';
import { inDemo } from '@/lib/demoSession';
import { sendChatMessageStream, textToSpeech, createChatSession, hasEmergencyContact } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

interface ChatContextType {
  messages: ChatMessage[];
  currentSessionId: string | null;
  isLoading: boolean;
  isTyping: boolean;
  sendMessage: (content: string) => Promise<boolean>;
  startNewSession: () => void;
  loadChatHistory: (sessionId?: string) => Promise<boolean>;
  loadExistingSession: (sessionId: string) => Promise<boolean>;
  playAudio: (text: string) => Promise<void>;
  isPlayingAudio: boolean;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setCurrentSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  needsEmergencyContact: boolean;
  onEmergencyContactAdded: () => void;
  dismissEmergencyContactPrompt: () => void;
  ensureSessionReady: () => Promise<string | null>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <ChatStateProvider key={user?.id ?? 'signed-out'}>{children}</ChatStateProvider>;
}

function ChatStateProvider({ children }: { children: React.ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [needsEmergencyContact, setNeedsEmergencyContact] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  // Start new chat session (request from backend)
  // Requires an emergency contact on file first — chat cannot start without one.
  const startNewSession = useCallback(async () => {
    if (!user?.id) {
      toast({
        title: 'Error',
        description: 'User not authenticated',
        variant: 'destructive',
      });
      return;
    }
    try {
      const hasContact = await hasEmergencyContact(user.id);
      if (!hasContact) {
        setNeedsEmergencyContact(true);
        return;
      }
      setNeedsEmergencyContact(false);
      const { id: newSessionId } = await createChatSession(user.id);
      setCurrentSessionId(newSessionId);
      setMessages([]);
    } catch (error) {
      console.error('Failed to create session:', error);
      toast({
        title: 'Error',
        description: 'Failed to create new chat session',
        variant: 'destructive',
      });
    }
  }, [user?.id, toast]);

  // Shared gate used by both text and voice sending: returns an existing
  // session id, or creates one after confirming an emergency contact is on
  // file. Returns null (and flips needsEmergencyContact) if blocked.
  const ensureSessionReady = useCallback(async (): Promise<string | null> => {
    if (!user?.id) {
      toast({
        title: 'Error',
        description: 'User not authenticated',
        variant: 'destructive',
      });
      return null;
    }
    if (currentSessionId) {
      return currentSessionId;
    }
    try {
      const hasContact = await hasEmergencyContact(user.id);
      if (!hasContact) {
        setNeedsEmergencyContact(true);
        return null;
      }
      setNeedsEmergencyContact(false);
      const { id: newSessionId } = await createChatSession(user.id);
      setCurrentSessionId(newSessionId);
      setMessages([]);
      return newSessionId;
    } catch (error) {
      console.error('Failed to create session:', error);
      toast({
        title: 'Error',
        description: 'Failed to create new chat session',
        variant: 'destructive',
      });
      return null;
    }
  }, [user?.id, currentSessionId, toast]);

  // Keep the draft and let the user choose when to retry.
  const onEmergencyContactAdded = useCallback(() => {
    setNeedsEmergencyContact(false);
  }, []);

  // Hides the blocking prompt without creating a session — the next attempt
  // to chat (New Chat, sending a message, or revisiting the app) re-checks
  // and re-triggers it, since no session actually got created.
  const dismissEmergencyContactPrompt = useCallback(() => {
    setNeedsEmergencyContact(false);
  }, []);

  // Load chat history for a specific session
  const loadChatHistory = useCallback(async (sessionId?: string) => {
    if (!user?.id || !sessionId) return false;
    setIsLoading(true);
    try {
      const { getChatMessages } = await import('@/lib/api');
      const data = await getChatMessages(sessionId, user.id);
      setCurrentSessionId(sessionId);
      setMessages(data.messages || []);
      return true;
    } catch {
      toast({ title: 'Could not load the conversation', variant: 'destructive' });
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, toast]);

  const loadExistingSession = useCallback(async (sessionId: string) => {
    if (!user?.id) return false;
    return sessionId === currentSessionId || loadChatHistory(sessionId);
  }, [user?.id, currentSessionId, loadChatHistory]);

  // Send message (SIMPLIFIED - backend handles all data persistence)
  const sendMessage = useCallback(async (content: string) => {
    if (!user || !content.trim()) return false;

    // Create session if none exists — but never without an emergency contact on file
    const sessionId = await ensureSessionReady();
    if (!sessionId) {
      return false;
    }

    setIsLoading(true);
    setIsTyping(true);

    // Add user message to state immediately
    const now = new Date().toISOString();
    const userMessage: ChatMessage = {
      id: `temp_${Date.now()}`,
      session_id: sessionId!,
      user_id: user.id,
      role: 'user',
      content,
      message: content,
      created_at: now,
    };

    // Placeholder assistant message that fills in progressively as tokens
    // stream in. Kept in state (with isStreaming: true) so the message list
    // can render it like any other assistant bubble, just still-in-progress.
    const assistantMessageId = `ai_${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantMessageId,
      session_id: sessionId!,
      user_id: user.id,
      role: 'assistant',
      content: '',
      message: '',
      created_at: new Date().toISOString(),
      isStreaming: true,
    };

    setMessages(prev => [...prev, userMessage, assistantMessage]);

    try {
      console.log('🚀 Streaming chat message from backend...');

      await sendChatMessageStream(content, user.id, sessionId!, false, {
        onToken: (text) => {
          setMessages(prev => prev.map(msg =>
            msg.id === assistantMessageId
              ? { ...msg, content: msg.content + text, message: (msg.message || '') + text }
              : msg
          ));
        },
        onDone: (chatResult) => {

          const updatedUserMessage: ChatMessage = {
            ...userMessage,
            id: chatResult.userMessage.id || userMessage.id,
            emotion: chatResult.userMessage.emotion,
            emotion_detected: chatResult.userMessage.emotion,
            emotion_confidence: chatResult.userMessage.confidence,
            confidence_score: chatResult.userMessage.confidence,
            metadata: chatResult.userMessage.metadata,
          };

          const finalAssistantMessage: ChatMessage = {
            id: chatResult.aiResponse.id || assistantMessageId,
            session_id: sessionId!,
            user_id: user.id,
            role: 'assistant',
            content: chatResult.aiResponse.message,
            message: chatResult.aiResponse.message,
            emotion: chatResult.userMessage.emotion,
            emotion_detected: chatResult.userMessage.emotion,
            emotion_confidence: chatResult.userMessage.confidence,
            confidence_score: chatResult.userMessage.confidence,
            metadata: chatResult.aiResponse.metadata,
            created_at: chatResult.aiResponse.timestamp || new Date().toISOString(),
            isStreaming: false,
          };

          setMessages(prev => [
            ...prev.filter(msg => msg.id !== userMessage.id && msg.id !== assistantMessageId),
            updatedUserMessage,
            finalAssistantMessage,
          ]);
        },
        onError: () => { throw new Error('Chat stream failed'); },
      });

      console.log('✅ Messages updated in frontend state');
      return true;

    } catch (error) {
      // Remove the temporary user + assistant messages on error
      setMessages(prev => prev.filter(msg => msg.id !== userMessage.id && msg.id !== assistantMessageId));

      throw error;
    } finally {
      console.log('🏁 Resetting loading states...');
      setIsLoading(false);
      setIsTyping(false);
    }
  }, [user, currentSessionId, toast, ensureSessionReady]);

  // Play audio using TTS (with browser fallback)
  const playAudio = useCallback(async (text: string) => {
    if (isPlayingAudio) return;

    // Browser-based speech synthesis fallback
    const playAudioBrowser = (text: string) => {
      try {
        if ('speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(text);
          
          // Configure voice settings
          utterance.rate = 0.9;
          utterance.pitch = 1.0;
          utterance.volume = 0.8;
          
          // Find a good English voice
          const voices = speechSynthesis.getVoices();
          const englishVoice = voices.find(voice => 
            voice.lang.startsWith('en') && voice.name.includes('Female')
          ) || voices.find(voice => voice.lang.startsWith('en'));
          
          if (englishVoice) {
            utterance.voice = englishVoice;
          }
          
          utterance.onend = () => {
            setIsPlayingAudio(false);
            console.log('✅ Browser TTS audio playback completed');
          };
          
          utterance.onerror = () => {
            setIsPlayingAudio(false);
            console.error('❌ Browser TTS audio playback error');
            toast({
              title: 'Audio Error',
              description: 'Browser text-to-speech failed.',
              variant: 'destructive',
            });
          };
          
          speechSynthesis.speak(utterance);
          console.log('🎵 Browser TTS audio playback started');
          
        } else {
          throw new Error('Speech synthesis not supported');
        }
      } catch (error) {
        setIsPlayingAudio(false);
        console.error('❌ Browser TTS Error:', error);
        toast({
          title: 'Audio Not Available',
          description: 'Text-to-speech is not supported in this browser.',
          variant: 'destructive',
        });
      }
    };

    try {
      setIsPlayingAudio(true);
      console.log('🔊 Attempting to generate audio...');
      
      if (inDemo()) return playAudioBrowser(text);
      // First try the backend TTS service
      try {
        const audioBlob = await textToSpeech(text);
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);
        
        audio.onended = () => {
          setIsPlayingAudio(false);
          URL.revokeObjectURL(audioUrl);
          console.log('✅ Backend TTS audio playback completed');
        };
        
        audio.onerror = () => {
          setIsPlayingAudio(false);
          URL.revokeObjectURL(audioUrl);
          console.error('❌ Backend TTS audio playback error');
          // Fall back to browser TTS
          playAudioBrowser(text);
        };

        await audio.play();
        console.log('🎵 Backend TTS audio playback started');
        return;
        
      } catch (backendError) {
        console.warn('⚠️ Backend TTS failed, falling back to browser TTS:', backendError);
        // Fall back to browser's built-in speech synthesis
        playAudioBrowser(text);
      }
      
    } catch (error: unknown) {
      console.error('❌ TTS Error:', error);
      setIsPlayingAudio(false);
      
      toast({
        title: 'Audio Generation Failed',
        description: 'All audio generation methods failed.',
        variant: 'destructive',
      });
    }
  }, [isPlayingAudio, toast]);

  const value = {
    messages,
    currentSessionId,
    isLoading,
    isTyping,
    sendMessage,
    startNewSession,
    loadChatHistory,
    loadExistingSession,
    playAudio,
    isPlayingAudio,
    setMessages,
    setCurrentSessionId,
    needsEmergencyContact,
    onEmergencyContactAdded,
    dismissEmergencyContactPrompt,
    ensureSessionReady,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}
