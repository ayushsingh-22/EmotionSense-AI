'use client';

import { memo, useCallback, useMemo } from 'react';
import { Sparkles, Copy, Edit3, RefreshCw, Check } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface ChatMessageProps {
  id: string;
  message: string;
  role: 'user' | 'assistant';
  timestamp?: string;
  isLoading?: boolean;
  editable?: boolean;
  onEditRequest?: (id: string) => void;
  onRegenerate?: () => void;
  isEdited?: boolean;
  isHighlighted?: boolean;
  hasContext?: boolean;
  contextLength?: number;
  emotion?: string | null;
  confidence?: number | null;
  onEdit?: (messageId: string, newMessage: string) => void;
}

const messageHeading: Components["h1"] = ({ children }) => <p className="font-semibold">{children}</p>;
const messageHeadings = {
  h1: messageHeading, h2: messageHeading, h3: messageHeading,
  h4: messageHeading, h5: messageHeading, h6: messageHeading,
};

// One calm dot colour per emotion instead of a gradient badge — informative
// without competing for attention with the message text.
const EMOTION_DOT: Record<string, string> = {
  joy: 'bg-amber-400',
  sadness: 'bg-blue-400',
  anger: 'bg-red-400',
  fear: 'bg-purple-400',
  surprise: 'bg-pink-400',
  disgust: 'bg-green-400',
  neutral: 'bg-gray-400',
};

export const ChatMessage = memo(function ChatMessage({
  id,
  message,
  role,
  timestamp,
  isLoading = false,
  editable = false,
  onEditRequest,
  onRegenerate,
  isEdited = false,
  isHighlighted = false,
  emotion,
  confidence,
}: ChatMessageProps) {
  const isUser = role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error('Failed to copy message', error);
    }
  }, [message]);

  const formattedTime = useMemo(() => {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [timestamp]);

  const emotionKey = emotion?.toLowerCase();
  const emotionDot = (emotionKey && EMOTION_DOT[emotionKey]) || 'bg-muted-foreground/50';

  return (
    <div
      className={cn(
        'group relative flex w-full items-start gap-3',
        isUser ? 'justify-end' : 'justify-start'
      )}
    >
      {!isUser && (
        <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-sunshine-container text-on-sunshine-container">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
      )}

      <div
        className={cn(
          'flex min-w-0 max-w-[85%] flex-col gap-1.5 sm:max-w-[75%] lg:max-w-2xl',
          isUser ? 'items-end' : 'items-start'
        )}
      >
        <div
          className={cn(
            'min-w-0 rounded-xl px-4 py-3 text-body-md text-on-surface',
            isUser
              ? 'rounded-tr-lg bg-primary-container text-on-primary-container'
              : 'bg-surface-container-lowest shadow-soft',
            isHighlighted && 'ring-2 ring-primary/40 rounded-2xl'
          )}
        >
          {isLoading ? (
            <div className="flex items-center gap-1.5 py-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/60 [animation-delay:0ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/60 [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/60 [animation-delay:300ms]" />
            </div>
          ) : (
            <div className="break-words [overflow-wrap:anywhere] [&>p]:mb-2 [&>p:last-child]:mb-0 [&>ul]:my-2 [&>ol]:my-2 [&>ul]:list-disc [&>ol]:list-decimal [&>ul]:pl-5 [&>ol]:pl-5 [&>li]:mb-1 [&_strong]:font-semibold [&_code]:rounded [&_code]:bg-surface-variant [&_code]:px-1 [&_code]:text-on-surface-variant [&_pre]:whitespace-pre-wrap [&_table]:w-full [&_table]:table-fixed [&_a]:underline">
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={messageHeadings}>
                {message}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Meta row: timestamp, edited flag, emotion chip, actions */}
        {!isLoading && (
          <div
            className={cn(
              'flex items-center gap-2 px-1 text-body-sm text-on-surface-variant',
              isUser && 'flex-row-reverse'
            )}
          >
            {formattedTime && <span>{formattedTime}</span>}

            {isEdited && <span className="text-primary">Edited</span>}

            {isUser && emotion && (
              <span className="inline-flex items-center gap-1.5" title={confidence ? `${Math.round(confidence * 100)}% confidence` : undefined}>
                <span className={cn('h-1.5 w-1.5 rounded-full', emotionDot)} />
                <span className="capitalize">{emotion}</span>
              </span>
            )}

            <div
              className={cn(
                'flex items-center gap-0.5 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100',
              )}
            >
              <Button
                variant="ghost"
                size="icon"
                aria-label="Copy message"
                onClick={handleCopy}
                className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </Button>

              {isUser && editable && onEditRequest && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit message"
                  onClick={() => onEditRequest(id)}
                  className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
              )}

              {!isUser && onRegenerate && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Regenerate response"
                  onClick={onRegenerate}
                  className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

ChatMessage.displayName = 'ChatMessage';
