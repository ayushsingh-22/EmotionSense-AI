'use client';

import { useEffect, useState } from 'react';
import { useTalkPreferences } from '@/store/talkPreferences';

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useTheme } from 'next-themes';
import { Palette, Brain, Info, Settings as SettingsIcon } from 'lucide-react';
import { GradientHeader } from '@/components/ui/GradientHeader';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { ProfileIdentity } from '@/components/profile/ProfileIdentity';
import { WellbeingSettings } from '@/components/WellbeingSettings';
import { DataExportSettings } from '@/components/DataExportSettings';
import { ClearSuggestionHistory } from '@/components/recommendations/ClearSuggestionHistory';


export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [themeReady, setThemeReady] = useState(false);
  const { preferences, updatePreferences } = useTalkPreferences();

  useEffect(() => setThemeReady(true), []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <GradientHeader 
        title="Settings"
        subtitle="Manage your profile, preferences and privacy."
        icon={<SettingsIcon className="h-10 w-10 text-primary" />}
      />
      <ProfileIdentity settings />
      <WellbeingSettings />
      <ClearSuggestionHistory />
      <DataExportSettings />

      {/* Appearance Settings */}
      <GlassPanel 
        title="Appearance"
        icon={<Palette className="h-6 w-6" />}
      >
        <div className="space-y-6">
          <div className="flex flex-col gap-3 p-5 rounded-2xl bg-background/80 border-2 border-border/40 backdrop-blur-sm hover:border-primary/40 transition-all sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label htmlFor="theme" className="text-base font-semibold">Theme Preference</Label>
              <p className="text-sm text-muted-foreground mt-1">
                Choose your preferred color scheme for the best experience
              </p>
            </div>
            <Select value={themeReady ? (theme ?? 'system') : 'system'} onValueChange={setTheme} disabled={!themeReady}>
              <SelectTrigger id="theme" className="h-12 rounded-2xl border-2 focus:border-primary/60 focus:ring-4 focus:ring-primary/20 shadow-md sm:w-44 sm:shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">☀️ Light</SelectItem>
                <SelectItem value="dark">🌙 Dark</SelectItem>
                <SelectItem value="system">💻 System</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </GlassPanel>

      {/* Analysis Settings */}
      <GlassPanel 
        title="Talk preferences"
        icon={<Brain className="h-6 w-6" />}
      >
        <div className="space-y-6">
          <div className="flex flex-col gap-3 p-5 rounded-2xl bg-background/80 border-2 border-border/40 backdrop-blur-sm hover:border-primary/40 transition-all sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <Label htmlFor="default-mode" className="text-base font-semibold">Default conversation mode</Label>
              <p className="text-sm text-muted-foreground">
                Choose how to start a conversation in Talk.
              </p>
            </div>
            <Select
              value={preferences.defaultMode}
              onValueChange={(value: 'text' | 'voice') =>
                updatePreferences({ defaultMode: value })
              }
            >
              <SelectTrigger id="default-mode" className="h-12 rounded-2xl border-2 focus:border-primary/60 focus:ring-4 focus:ring-primary/20 shadow-md sm:w-48 sm:shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Text</SelectItem>
                <SelectItem value="voice">Voice</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Separator className="my-6" />

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-4">
            <div className="space-y-1">
              <Label htmlFor="voice-enabled" className="text-base font-semibold">Voice Recording</Label>
              <p className="text-sm text-muted-foreground">
                Enable microphone access for voice emotion analysis
              </p>
            </div>
            <Switch
              id="voice-enabled"
              checked={preferences.voiceEnabled}
              onCheckedChange={(checked) =>
                updatePreferences({ voiceEnabled: checked })
              }
              className="data-[state=checked]:bg-primary"
            />
          </div>

          <Separator className="my-6" />

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-container-low p-4">
            <div className="space-y-1">
              <Label htmlFor="tts-enabled" className="text-base font-semibold">Text-to-Speech</Label>
              <p className="text-sm text-muted-foreground">
                Enable voice playback for MindHaven responses
              </p>
            </div>
            <Switch
              id="tts-enabled"
              checked={preferences.ttsEnabled}
              onCheckedChange={(checked) =>
                updatePreferences({ ttsEnabled: checked })
              }
              className="data-[state=checked]:bg-primary"
            />
          </div>
        </div>
      </GlassPanel>

      {/* About */}
      <GlassPanel 
        title="About MindHaven"
        icon={<Info className="h-6 w-6" />}
      >
        <div className="p-5 rounded-2xl bg-surface-container-low">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="font-semibold text-base mb-2 text-primary">Platform</h4>
              <p className="text-sm text-muted-foreground">
                <strong className="text-foreground">MindHaven</strong> - Advanced Multi-Modal Emotion Detection Platform
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-base mb-2 text-primary">Version</h4>
              <p className="text-sm text-muted-foreground font-medium">1.0.0</p>
            </div>
            <div>
              <h4 className="font-semibold text-base mb-2 text-primary">AI Models</h4>
              <p className="text-sm text-muted-foreground">
                Powered by BiLSTM and HuggingFace transformer models for precise emotion analysis
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-base mb-2 text-primary">Technology</h4>
              <p className="text-sm text-muted-foreground">
                Next.js, TypeScript, Neon Postgres, and advanced neural networks
              </p>
            </div>
          </div>
        </div>
      </GlassPanel>
    </div>
  );
}
