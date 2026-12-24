/**
 * Safety Detection Helper
 * Detects high-risk messages and triggers emergency alerts
 */

import { classify } from '../../../contracts/talkSafety.mjs';
import config from '../config/index.js';

/**
 * Check if a message contains high-risk indicators
 * @param {string} message - User message text
 * @returns {Object} - { isHighRisk: boolean, riskLevel: 'high'|'medium'|null, matchedKeywords: string[] }
 */
export const detectRiskLevel = message => classify(message, config.safety);

/**
 * Check if high-risk detection should trigger emergency alert
 * @param {string} detectedEmotion - Emotion detected by model (e.g., 'sad', 'angry')
 * @param {string} riskLevel - Risk level from detectRiskLevel
 * @returns {boolean} - Should send alert
 */
export const shouldTriggerEmergencyAlert = (detectedEmotion, riskLevel) => {
  if (!config.safety.enableEmergencyAlerts) {
    return false;
  }

  // High-risk always triggers alert
  if (riskLevel === 'high') {
    return true;
  }

  // Medium-risk + sad/negative emotion triggers alert
  if (riskLevel === 'medium' && detectedEmotion && (detectedEmotion.toLowerCase().includes('sad') || detectedEmotion.toLowerCase().includes('angry'))) {
    return true;
  }

  return false;
};

/**
 * Check if emotion indicates distress
 * @param {string} emotion - Detected emotion
 * @returns {boolean} - Is negative emotion
 */
export const isNegativeEmotion = (emotion) => {
  if (!emotion || typeof emotion !== 'string') {
    return false;
  }

  const negativeEmotions = ['sadness', 'anger', 'fear', 'disgust'];
  return negativeEmotions.some(e => emotion.toLowerCase().includes(e));
};
