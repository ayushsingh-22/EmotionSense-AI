'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { Activity, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { 
  getDailyInsights, 
  getWeeklyInsights,
  type DailyInsight,
  type WeeklyInsight
} from '@/lib/insightsApi';
import { WeeklyMoodJourney } from '@/components/insights/WeeklyMoodJourney';
import { TodayEmotionalFlow } from '@/components/insights/TodayEmotionalFlow';
import { MinimalistWeeklyChart } from '@/components/insights/MinimalistWeeklyChart';
import { format, parseISO } from 'date-fns';

export default function InsightsPage() {
  const { user } = useAuth();
  const [dailyInsights, setDailyInsights] = useState<DailyInsight[]>([]);
  const [weeklyInsights, setWeeklyInsights] = useState<WeeklyInsight[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    if (!user?.id) return;
    
    setIsLoading(true);
    try {
      const [daily, weekly] = await Promise.all([
        getDailyInsights(user.id),
        getWeeklyInsights(user.id, 4)
      ]);

      setDailyInsights(daily);
      setWeeklyInsights(weekly);
    } catch (error) {
      console.error('Error loading insights:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-5xl">
        <Card>
          <CardContent className="p-3 sm:p-6">
            <p className="text-sm text-muted-foreground">Please log in to view your insights.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Clean Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Insights</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Your emotional journey at a glance
        </p>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="text-center space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="text-sm text-muted-foreground">Loading insights...</p>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && dailyInsights.length === 0 && weeklyInsights.length === 0 && (
        <Card className="border border-border">
          <CardContent className="p-5 text-center sm:p-12">
            <Activity aria-hidden="true" className="mx-auto mb-4 size-14 rounded-full bg-primary-container p-3 text-primary" />
            <h2 className="text-headline-md">No insights yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-on-surface-variant">
              As you talk with MindHaven, patterns in how you feel can appear here.
            </p>
            <Link href="/talk" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-on-primary">
              Start a conversation
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Today's Emotional Flow - Premium Component */}
      {!isLoading && dailyInsights.length > 0 && (
        <TodayEmotionalFlow insight={dailyInsights[0]} />
      )}

      {/* Weekly Mood Journey - 30 Day Timeline */}
      {!isLoading && weeklyInsights.length > 0 && (
        <WeeklyMoodJourney weeklyInsights={weeklyInsights} />
      )}

      {/* Weekly Trends - Collapsible Weekly Cards */}
      {!isLoading && weeklyInsights.map((week, idx) => {
        // State needs to be inside the component, so we'll use a separate component
        return <CollapsibleWeekCard key={idx} week={week} index={idx} />;
      })}
    </div>
  );
}

// Collapsible Week Card Component
function CollapsibleWeekCard({ week, index }: { week: WeeklyInsight; index: number }) {
  const [isOpen, setIsOpen] = useState(index === 0); // First card open by default

  return (
    <Card className="border border-border overflow-hidden">
      <div 
        className="bg-primary-container/60 p-5 cursor-pointer hover:bg-primary-container transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold">
              {index === 0 ? 'This Week' : `${index === 1 ? 'Last Week' : format(parseISO(week.week_start), 'MMM d')} - ${format(parseISO(week.week_end), 'MMM d')}`}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              {week.active_days} active days • {week.total_activities} activities
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Avg Mood</p>
              <p className="text-4xl font-bold text-primary">{Math.round(week.avg_mood_score)}</p>
            </div>
            <motion.div
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ duration: 0.3 }}
              className="ml-2"
            >
              <ChevronDown className="h-6 w-6 text-muted-foreground" />
            </motion.div>
          </div>
        </div>
      </div>
      
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <CardContent className="p-6 space-y-6">
              {/* Reflection Text */}
              {week.reflection_text && (
                <div className="bg-muted/30 rounded-lg p-4 border-l-4 border-primary">
                  <div className="prose prose-sm dark:prose-invert max-w-none text-sm text-foreground/90 italic [&>p]:mb-2 [&>p:last-child]:mb-0 [&_strong]:font-bold [&_strong]:text-foreground">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>
                      {`"${week.reflection_text}"`}
                    </ReactMarkdown>
                  </div>
                </div>
              )}

              {/* Weekly Chart */}
              <MinimalistWeeklyChart 
                dailyArc={week.daily_arc}
                weekStart={week.week_start}
                weekEnd={week.week_end}
              />
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
