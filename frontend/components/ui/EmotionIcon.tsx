'use client';

import { motion } from 'framer-motion';
import { Smile, Frown, Meh, Heart, Zap, Cloud, LucideIcon } from 'lucide-react';

interface EmotionIconProps {
  emotion: string;
  size?: number;
  animated?: boolean;
  className?: string;
}

const emotionConfig: Record<string, { icon: LucideIcon; gradient: string }> = {
  joy: { 
    icon: Smile, 
    gradient: 'from-yellow-400 to-orange-500',
  },
  happiness: { 
    icon: Smile, 
    gradient: 'from-yellow-400 to-orange-500',
  },
  sadness: { 
    icon: Frown, 
    gradient: 'from-blue-400 to-cyan-500',
  },
  neutral: { 
    icon: Meh, 
    gradient: 'from-gray-400 to-slate-500',
  },
  love: { 
    icon: Heart, 
    gradient: 'from-pink-400 to-rose-500',
  },
  anger: { 
    icon: Zap, 
    gradient: 'from-red-400 to-orange-600',
  },
  fear: { 
    icon: Cloud, 
    gradient: 'from-purple-400 to-indigo-500',
  },
  surprise: { 
    icon: Zap, 
    gradient: 'from-green-400 to-emerald-500',
  },
};

export function EmotionIcon({ 
  emotion, 
  size = 24,
  animated = true,
  className = ''
}: EmotionIconProps) {
  const emotionKey = emotion.toLowerCase();
  const config = emotionConfig[emotionKey] || emotionConfig.neutral;
  const Icon = config.icon;

  if (!animated) {
    return (
      <div className={`p-2 rounded-lg bg-gradient-to-br ${config.gradient} ${className}`}>
        <Icon size={size} className="text-white" />
      </div>
    );
  }

  return (
    <motion.div
      className={`p-2 rounded-lg bg-gradient-to-br ${config.gradient} ${className}`}
      whileHover={{ scale: 1.1, rotate: 5 }}
    >
      <Icon size={size} className="text-white" />
    </motion.div>
  );
}
