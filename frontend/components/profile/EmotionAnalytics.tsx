'use client';

import { api } from '@/lib/api';

import { useState, useEffect, useCallback } from 'react';
import { BarChart3, TrendingUp, Filter } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EMOTION_CONFIG } from '@/types';
import type { EmotionHistoryMessage } from '@/lib/types';
import { normalizeEmotion, getDominantEmotion } from '@/lib/emotionScoring';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { format } from 'date-fns';

interface EmotionStats {
  emotion: string;
  count: number;
  percentage: number;
  avgConfidence: number;
}

interface AnalyticsData {
  totalSessions: number;
  averageConfidence: number;
  mostFrequentEmotion: string;
  emotionBreakdown: EmotionStats[];
  timelineData: Array<{
    date: string;
    count: number;
    avgConfidence: number;
    dominantEmotion: string;
  }>;
  dateRange: {
    start: Date | null;
    end: Date;
  };
}

type FilterType = 'lifetime' | '30days' | '7days' | 'custom' | 'emotion';

interface EmotionAnalyticsProps {
  userId: string;
}

export function EmotionAnalytics({ userId }: EmotionAnalyticsProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [filterType, setFilterType] = useState<FilterType>('lifetime');
  const [selectedEmotion, setSelectedEmotion] = useState<string>('all');

  const fetchAnalytics = useCallback(async () => {
    if (!userId) return;

    try {

      const now = new Date();
      const params = new URLSearchParams();
      if (filterType === '7days' || filterType === '30days') {
        params.set('range', filterType);
      }
      if (filterType === 'emotion' && selectedEmotion !== 'all') {
        params.set('emotion', selectedEmotion);
      }

      const { data: { messages } } = await api.get<{ messages: EmotionHistoryMessage[] }>('/api/messages/emotion-history', { params });

      if (!messages || messages.length === 0) {
        setData({
          totalSessions: 0,
          averageConfidence: 0,
          mostFrequentEmotion: 'neutral',
          emotionBreakdown: [],
          timelineData: [],
          dateRange: {
            start: null,
            end: now,
          },
        });
        return;
      }

      // Group messages by date for timeline
      const messagesByDate: Record<string, typeof messages> = {};
      messages.forEach((msg) => {
        const dateKey = format(new Date(msg.created_at), 'yyyy-MM-dd');
        if (!messagesByDate[dateKey]) {
          messagesByDate[dateKey] = [];
        }
        messagesByDate[dateKey].push(msg);
      });

      // Create timeline data — normalize labels first (e.g. "happy" -> "joy")
      // so variant raw model outputs don't split votes or fail to map to an
      // emoji/color, then pick the dominant emotion by confidence-weighted
      // vote (not raw frequency) — matching Insights/Journal's algorithm so
      // the same day's data can't disagree between screens.
      const timelineData = Object.entries(messagesByDate)
        .map(([date, msgs]) => {
          const emotionCounts: { [key: string]: number } = {};
          let totalConfidence = 0;

          msgs.forEach((msg) => {
            const emotion = normalizeEmotion(msg.emotion);
            emotionCounts[emotion] = (emotionCounts[emotion] || 0) + 1;
            totalConfidence += msg.emotion_confidence || 0;
          });

          const dominantEmotion = getDominantEmotion(
            msgs.map((msg) => ({ emotion: msg.emotion, confidence: msg.emotion_confidence }))
          );

          return {
            date,
            count: msgs.length,
            avgConfidence: totalConfidence / msgs.length,
            dominantEmotion,
          };
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      // Calculate emotion breakdown
      const emotionCounts: { [key: string]: { count: number; totalConfidence: number } } = {};
      messages.forEach((msg) => {
        const emotion = normalizeEmotion(msg.emotion);
        if (!emotionCounts[emotion]) {
          emotionCounts[emotion] = { count: 0, totalConfidence: 0 };
        }
        emotionCounts[emotion].count++;
        emotionCounts[emotion].totalConfidence += msg.emotion_confidence || 0;
      });

      const emotionBreakdown: EmotionStats[] = Object.entries(emotionCounts)
        .map(([emotion, data]) => ({
          emotion,
          count: data.count,
          percentage: (data.count / messages.length) * 100,
          avgConfidence: data.totalConfidence / data.count,
        }))
        .sort((a, b) => b.count - a.count);

      const averageConfidence =
        messages.reduce((sum, msg) => sum + (msg.emotion_confidence || 0), 0) / messages.length;

      const mostFrequentEmotion = getDominantEmotion(
        messages.map((msg) => ({ emotion: msg.emotion, confidence: msg.emotion_confidence }))
      );

      const firstMessageDate = messages.length > 0 ? new Date(messages[messages.length - 1].created_at) : null;

      setData({
        totalSessions: messages.length,
        averageConfidence,
        mostFrequentEmotion,
        emotionBreakdown,
        timelineData,
        dateRange: {
          start: firstMessageDate,
          end: now,
        },
      });
    } catch (error) {
      console.error('Error calculating analytics:', error);
    } finally {
      setIsLoading(false);
    }
  }, [userId, filterType, selectedEmotion]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const getEmotionColor = (emotion: string) => {
    return EMOTION_CONFIG[emotion as keyof typeof EMOTION_CONFIG]?.color || '#666';
  };

  const getEmotionEmoji = (emotion: string) => {
    const normalized = normalizeEmotion(emotion);
    return EMOTION_CONFIG[normalized as keyof typeof EMOTION_CONFIG]?.emoji || '😐';
  };

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-primary-container/50 p-4 rounded-2xl border-2 border-border">
        <div className="flex items-center gap-2">
          <Filter className="h-5 w-5 text-primary" />
          <span className="font-semibold text-primary">Filter Analytics</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <Select value={filterType} onValueChange={value => { setIsLoading(true); setFilterType(value as FilterType); }}>
            <SelectTrigger aria-label="Filter analysis period" className="w-[180px] border-2 rounded-xl">
              <SelectValue placeholder="Select period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="lifetime">Lifetime</SelectItem>
              <SelectItem value="30days">Last 30 Days</SelectItem>
              <SelectItem value="7days">Last 7 Days</SelectItem>
              <SelectItem value="emotion">By Emotion</SelectItem>
            </SelectContent>
          </Select>

          {filterType === 'emotion' && (
            <Select value={selectedEmotion} onValueChange={value => { setIsLoading(true); setSelectedEmotion(value); }}>
              <SelectTrigger aria-label="Filter by emotion" className="w-[150px] border-2 rounded-xl">
                <SelectValue placeholder="All emotions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Emotions</SelectItem>
                <SelectItem value="joy">😀 Joy</SelectItem>
                <SelectItem value="sadness">😭 Sadness</SelectItem>
                <SelectItem value="anger">🤬 Anger</SelectItem>
                <SelectItem value="fear">😨 Fear</SelectItem>
                <SelectItem value="neutral">😐 Neutral</SelectItem>
                <SelectItem value="surprise">😲 Surprise</SelectItem>
                <SelectItem value="disgust">🤢 Disgust</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary mb-4">
            <BarChart3 className="h-8 w-8 text-on-primary" />
          </div>
          <p className="text-muted-foreground">Loading analytics...</p>
        </div>
      ) : !data || data.totalSessions === 0 ? (
        <div className="text-center py-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-surface-container-low mb-4">
            <BarChart3 className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="text-lg font-medium text-muted-foreground mb-2">No emotion data yet</p>
          <p className="text-sm text-muted-foreground">
            Start using the app to see your emotional journey analytics
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Overview Stats */}
          <div className="grid grid-cols-1 min-[390px]:grid-cols-3 gap-2 sm:gap-4">
            <div className="grid min-w-0 content-center rounded-2xl bg-surface-container-low px-1 py-4 text-center [overflow-wrap:anywhere] sm:p-6">
              <div className="mb-2 text-2xl font-bold text-primary sm:text-4xl">
                {data.totalSessions}
              </div>
              <div className="text-sm text-primary font-medium">Analyses</div>
            </div>

            <div className="grid min-w-0 content-center rounded-2xl bg-surface-container-low px-1 py-4 text-center [overflow-wrap:anywhere] sm:p-6">
              <div className="mb-2 text-2xl font-bold text-primary sm:text-4xl">
                {Math.round(data.averageConfidence * 100)}%
              </div>
              <div className="text-sm text-primary font-medium">Avg. confidence</div>
            </div>

            <div className="grid min-w-0 content-center rounded-2xl bg-surface-container-low px-1 py-4 text-center [overflow-wrap:anywhere] sm:p-6">
              <div className="mb-2 text-2xl sm:text-4xl">
                {getEmotionEmoji(data.mostFrequentEmotion)}
              </div>
              <div className="text-sm text-secondary font-medium capitalize">
                {data.mostFrequentEmotion}
              </div>
            </div>
          </div>

          {/* Timeline Chart - Emotion Analysis Over Time */}
          <div className="rounded-2xl border bg-card p-3 sm:p-6">
            <h4 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              <span className="text-primary">
                Emotion Analysis Timeline
              </span>
            </h4>
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={data.timelineData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" opacity={0.3} />
                <XAxis
                  dataKey="date"
                  stroke="rgb(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(value) => format(new Date(value), 'MMM d')}
                />
                <YAxis
                  yAxisId="left"
                  stroke="rgb(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  label={{ value: 'Messages', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  stroke="#10b981"
                  fontSize={12}
                  tickLine={false}
                  domain={[0, 1]}
                  tickFormatter={(value) => `${Math.round(value * 100)}%`}
                  label={{ value: 'Confidence', angle: 90, position: 'insideRight', style: { fontSize: 12 } }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(17, 24, 39, 0.95)',
                    border: 'none',
                    borderRadius: '12px',
                    color: '#fff',
                  }}
                  labelFormatter={(value) => format(new Date(value as string), 'MMMM d, yyyy')}
                  formatter={(value: number | string, name: string) => {
                    if (name === 'avgConfidence') {
                      return [`${Math.round((value as number) * 100)}%`, 'Avg Confidence'];
                    }
                    return [value, 'Messages'];
                  }}
                />
                <Line isAnimationActive={false}
                  yAxisId="left"
                  type="monotone"
                  dataKey="count"
                  stroke="rgb(var(--primary))"
                  strokeWidth={3}
                  dot={{ r: 4, fill: 'rgb(var(--primary))', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6, strokeWidth: 3 }}
                />
                <Line isAnimationActive={false}
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgConfidence"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 5, strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Emotion Breakdown List */}
          <div className="rounded-2xl bg-surface-container-low p-3 sm:p-6">
            <h4 className="text-lg font-semibold mb-4 text-on-surface">Emotion Breakdown</h4>
            <div className="space-y-3">
              {data.emotionBreakdown.map(emotion => (
                <div
                  key={emotion.emotion}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-4"
                >
                  <div className="flex items-center space-x-3">
                    <span className="text-3xl">{getEmotionEmoji(emotion.emotion)}</span>
                    <span className="capitalize font-medium text-on-surface">
                      {emotion.emotion}
                    </span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="text-sm text-muted-foreground font-medium">
                      {emotion.count} sessions
                    </div>
                    <Badge
                      className="px-3 py-1 font-semibold text-on-surface"
                      style={{
                        backgroundColor: getEmotionColor(emotion.emotion) + '20',
                        border: `1px solid ${getEmotionColor(emotion.emotion)}40`,
                      }}
                    >
                      {Math.round(emotion.percentage)}%
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
