import safeLog from '../utils/logger.js';
/** Speech transcription for voice conversations. */

import fs from 'fs';
import { transcribeWithGroq } from './groqTranscription.js';
import config from '../config/index.js';
import { getGroqSttModel } from '../utils/modelCatalog.js';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

// Set ffmpeg path
ffmpeg.setFfmpegPath(ffmpegInstaller.path);


/**
 * Convert audio file to WAV format for better compatibility with Groq
 * Converts WebM, MP3, OGG, etc. to WAV
 */
const convertToWav = async (inputPath) => {
  return new Promise((resolve, reject) => {
    const outputPath = inputPath.replace(/\.[^.]+$/, '.wav');
    
    safeLog.log(`🎵 Converting audio to WAV format...`);
    safeLog.log(`   Input: ${inputPath}`);
    safeLog.log(`   Output: ${outputPath}`);
    
    ffmpeg(inputPath)
      .toFormat('wav')
      .audioCodec('pcm_s16le')
      .audioFrequency(16000) // Standard sample rate for speech recognition
      .audioChannels(1) // Mono
      .on('end', () => {
        safeLog.log(`✅ Audio converted to WAV successfully`);
        resolve(outputPath);
      })
      .on('error', (err) => {
        safeLog.error(`❌ FFmpeg conversion error:`, err.message);
        reject(new Error(`Audio conversion failed: ${err.message}`));
      })
      .save(outputPath);
  });
};

/**
 * Speech-to-Text using Groq Whisper API
 * Supports multiple languages including English and Hindi
 */
export const speechToTextGroq = async (audioPath) => {
  safeLog.log(`🎙️ Converting speech to text using Groq Whisper...`);
  
  let wavPath = audioPath;
  let tempWavFile = null;
  let stage = 'input';
  
  try {
    // Check if API key is configured
    if (!config.stt.groq.apiKey || config.stt.groq.apiKey === 'your_groq_api_key_here') {
      throw new Error('Groq API key not configured. Please set GROQ_API_KEY in .env file');
    }

    // Validate that audio file exists and has content
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Audio file not found: ${audioPath}`);
    }
    
    const fileStats = fs.statSync(audioPath);
    if (fileStats.size === 0) {
      throw new Error(`Audio file is empty (0 bytes): ${audioPath}`);
    }
    safeLog.log(`📁 Audio file size: ${fileStats.size} bytes`);

    // Convert WebM or other formats to WAV for better Groq compatibility
    if (audioPath.toLowerCase().endsWith('.webm') || 
        audioPath.toLowerCase().endsWith('.mp3') ||
        audioPath.toLowerCase().endsWith('.ogg')) {
      safeLog.log(`🔄 Converting audio format to WAV for Groq compatibility...`);
      stage = 'audio_conversion';
      tempWavFile = audioPath.replace(/\.[^.]+$/, '.wav');
      wavPath = await convertToWav(audioPath);
      
      // Verify conversion result
      if (!fs.existsSync(wavPath)) {
        throw new Error(`WAV conversion failed: output file not created`);
      }
      const wavStats = fs.statSync(wavPath);
      safeLog.log(`✅ WAV file created: ${wavStats.size} bytes`);
    }

    // Create transcription with auto language detection
    const sttModel = await getGroqSttModel();
    safeLog.log(`🌐 Calling Groq API with model: ${sttModel}`);
    safeLog.log(`🌐 Language detection: ${config.stt.groq.language ? config.stt.groq.language : 'AUTO-DETECT (All languages)'}`);

    // Build transcription options - only include language if explicitly set
    stage = 'provider';
    const transcription = await transcribeWithGroq({audioPath:wavPath,apiKey:config.stt.groq.apiKey,model:sttModel,temperature:config.stt.groq.temperature,responseFormat:config.stt.groq.responseFormat,language:config.stt.groq.language});

    // Extract transcript text
    const transcript = transcription.text || '';
    
    // Calculate confidence (Groq doesn't provide confidence directly, use segment data if available)
    let confidence = 0.9; // Default high confidence for Groq Whisper
    if (transcription.segments && transcription.segments.length > 0) {
      // Average the confidence from segments if available
      const avgConfidence = transcription.segments.reduce((sum, seg) => {
        return sum + (seg.no_speech_prob ? 1 - seg.no_speech_prob : 0.9);
      }, 0) / transcription.segments.length;
      confidence = avgConfidence;
    }

    // Get detected language from Whisper response
    const detectedLanguage = transcription.language || config.stt.groq.language || 'en';
    
    safeLog.log(`   Confidence: ${(confidence * 100).toFixed(1)}%`);
    safeLog.log(`   Detected Language: ${detectedLanguage} (auto-detected by Whisper)`);

    return {
      transcript: transcript.trim(),
      confidence: confidence,
      provider: 'groq',
      model: sttModel,
      language: detectedLanguage, // Language auto-detected by Whisper
      duration: transcription.duration,
      segments: transcription.segments || [],
      words: transcription.words || []
    };

  } catch (error) {
    safeLog.error({provider:'groq'});
    
    // Return empty transcript on error
    return {
      transcript: "",
      confidence: 0,
      provider: 'groq',
      error: 'Speech transcription unavailable',
      diagnostic: error.diagnostic || {stage,provider:'groq'}
    };
  } finally {
    // Clean up temporary WAV file if it was created
    if (tempWavFile && fs.existsSync(tempWavFile)) {
      try {
        fs.unlinkSync(tempWavFile);
        safeLog.log(`🧹 Cleaned up temporary WAV file`);
      } catch (err) {
        safeLog.warn(`⚠️ Failed to clean up temp file: ${err.message}`);
      }
    }
  }
};
