# Talk consolidation and caller inventory

## Removed API surface

| Removed | Former callers | Checks against remaining callers |
| --- | --- | --- |
| POST `/api/analyze/text` and `textRoutes.js` | `frontend/app/text/page.tsx` through `analyzeText` | No hits in the Android runtime or remaining web code. Chat directly calls the shared `analyzeTextEmotion` service, which stays. |
| POST `/api/analyze/voice` and `voiceRoutes.js` | Standalone `/voice` through `analyzeVoice` | Voice chat uses `/api/chat/voice`, `/api/chat/voice/stream`, and `/api/chat/transcribe`. These retain the upload and voice-consent middleware and the Groq speech-to-text implementation. |
| POST `/api/analyze/multimodal` and `multiModalRoutes.js` | Standalone `/multimodal` through `analyzeMultiModal` | No remaining web or Android calls. The fusion service was imported only by this route. |
| Voice-emotion feature extraction, classifiers, two Python entry points, and multimodal fusion | Standalone voice and combined routes | The only imports of `analyzeVoiceEmotion` and `fuseEmotions` were the two retired routes. Chat imports `speechToTextGroq` and handles emotion tagging through the text service. |
| `saveAnalysisResult` and the standalone text-body validator | Retired analyzer routes | Chat had an unused import of the save helper. It writes chat messages and activity through separate helpers. The standalone `/api/response/regenerate` client stub was also removed. There was no mounted handler for that URL. |

The audit covered tracked source in this checkout and the Android checkout at `feature/2c-wellbeing`. To reproduce the endpoint and service searches, run these from the web checkout.

```powershell
rg -n 'api/analyze|analyze(Text|Voice|MultiModal)|fuseEmotions|saveAnalysisResult|speechToTextGroq' frontend backend/src
git -C ../MindHavenApp grep -inE 'api/analyze|analyze/(text|voice|multimodal)|response/regenerate|emergency/(save|update)' -- '*.kt' '*.java' '*.xml' '*.kts'
rg -n 'emotionAnalysis|getEmotionAnalysisByDateRange|getAnalysisResultsByUser|getAnalysisResultById' backend/src
```

## Retained data and shared code

- The account export reads `EmotionAnalysis`. The cron health probe reads one row ID to check database connectivity. The storage module still defines legacy analysis read helpers with no live call sites found.
- Insights reads master activity. Journal generation reads chat messages and generated daily summaries. Chat still tags emotions through the shared text service, writes messages and activity, and keeps voice-processing consent.
- Account deletion retains the Prisma cascading relation from `User` to `EmotionAnalysis`. No table, schema, existing analysis row, or export contract was changed.
- The app removes the unscoped `emotion-ai-storage` key on load. The replacement key keeps only Talk preferences and existing chat overrides. The cleanup never copies analyzer history or results.

## Emergency contact contract

`POST /api/emergency/save` and both supported methods for `/api/emergency/update` require a JSON boolean `notifyEnabled`. A missing field or a string is rejected. The transaction takes the emergency-contact lock followed by the consent lock. Both the contact and consent event commit together when an event is needed. A true choice records a grant for the selected recipient, and a false choice records a withdrawal if a grant exists. Sending email to the current contact still requires both the enabled flag and current grant.

The form leaves alerts off for a new or replacement recipient. Saving details for the same recipient preserves the existing choice unless the user changes it. The dialog explains that email alerts are optional and can be turned off in Profile.

## Deleted files

- `backend/src/multi-modal-layer/index.js`
- `backend/src/routes/multiModalRoutes.js`
- `backend/src/routes/textRoutes.js`
- `backend/src/routes/voiceRoutes.js`
- `backend/src/voice-service/emotion_inference.py`
- `backend/src/voice-service/huggingface_emotion.py`
- `frontend/app/chat/enhanced-page.tsx`
- `frontend/app/chat/layout.tsx`
- `frontend/app/chat/page-optimized.tsx`
- `frontend/app/chat/page.tsx`
- `frontend/app/history/layout.tsx`
- `frontend/app/history/page.tsx`
- `frontend/app/multimodal/layout.tsx`
- `frontend/app/multimodal/page.tsx`
- `frontend/app/text/layout.tsx`
- `frontend/app/text/page.tsx`
- `frontend/app/voice/layout.tsx`
- `frontend/app/voice/page.tsx`
- `frontend/components/chat/ChatBubble.tsx`
- `frontend/components/chat/ChatInput.tsx`
- `frontend/components/chat/ChatLayout.tsx`
- `frontend/components/chat/ChatSidebar.tsx`
- `frontend/components/chat/EnhancedVoiceControls.tsx`
- `frontend/components/chat/EnhancedVoiceMode.tsx`
- `frontend/components/chat/NewUnifiedChatInput.tsx`
- `frontend/components/chat/OptimizedChatContainer.tsx`
- `frontend/components/chat/SimpleVoiceRecorder.tsx`
- `frontend/components/chat/SpeechRecognition.tsx`
- `frontend/components/chat/TypingIndicator.tsx`
- `frontend/components/chat/UnifiedChatInput.tsx`
- `frontend/components/chat/VoiceStateIndicator.tsx`
- `frontend/components/chat/WorkingVoiceRecorder.tsx`
- `frontend/components/debug/ChatDebugPanel.tsx`
- `frontend/components/emotions/AIResponseBox.tsx`
- `frontend/components/emotions/DualModelCompare.tsx`
- `frontend/components/emotions/EmotionBarChart.tsx`
- `frontend/components/emotions/EmotionCard.tsx`
- `frontend/components/emotions/EmotionTimeline.tsx`
- `frontend/components/emotions/ModelPerformance.tsx`
- `frontend/components/emotions/SessionStats.tsx`
- `frontend/components/home/RecentChats.tsx`
- `frontend/components/voice/VoiceRecorder.tsx`
- `frontend/components/voice/WaveformVisualizer.tsx`
- `frontend/hooks/useVoiceRecorder.ts`
- `frontend/store/useStore.ts`
