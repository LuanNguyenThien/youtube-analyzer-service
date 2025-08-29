import axios from 'axios';
import fs from 'fs';
import FormData from 'form-data';
import { logger } from '../utils/logger';
import { TranscriptResult } from './youtubeAnalyzer';

export interface ElevenLabsResponse {
  language_code: string;
  language_probability: number;
  text: string;
  words: ElevenLabsWord[];
}

export interface ElevenLabsWord {
  text: string;
  start: number;
  end: number;
  type: 'word' | 'audio_event' | 'spacing';
  speaker_id?: string;
  logprob?: number;
}

export async function transcribeAudio(audioPath: string): Promise<TranscriptResult> {
  try {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    
    // For development/testing - return mock data if no API key
    if (!apiKey || apiKey === 'your_elevenlabs_api_key_here') {
      logger.warn('Using mock transcript for testing - configure proper ElevenLabs API key for production');
      return {
        language_code: 'en',
        language_probability: 0.95,
        text: 'This is a mock transcript for testing purposes. The actual transcription would appear here when ElevenLabs API is properly configured.',
        words: [
          {
            text: 'This',
            start: 0.0,
            end: 0.5,
            type: 'word',
            speaker_id: 'speaker_1'
          },
          {
            text: 'is',
            start: 0.5,
            end: 0.8,
            type: 'word',
            speaker_id: 'speaker_1'
          },
          {
            text: 'a',
            start: 0.8,
            end: 1.0,
            type: 'word',
            speaker_id: 'speaker_1'
          },
          {
            text: 'mock',
            start: 1.0,
            end: 1.5,
            type: 'word',
            speaker_id: 'speaker_1'
          },
          {
            text: 'transcript',
            start: 1.5,
            end: 2.5,
            type: 'word',
            speaker_id: 'speaker_1'
          }
        ],
        sentences: [
          {
            text: 'This is a mock transcript for testing purposes.',
            start_time: 0.0,
            end_time: 2.5,
            speaker: 'Speaker 1'
          }
        ]
      };
    }

    const apiUrl = process.env.ELEVENLABS_API_URL || 'https://api.elevenlabs.io/v1';

    // Check if file exists
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Audio file not found: ${audioPath}`);
    }

    // Get file stats for debugging
    const stats = fs.statSync(audioPath);
    logger.info(`Transcribing audio file: ${audioPath} (${stats.size} bytes)`);

    // Create form data with audio file
    const formData = new FormData();
    formData.append('file', fs.createReadStream(audioPath)); // Changed from 'audio' to 'file'
    formData.append('model_id', 'scribe_v1');
    formData.append('diarize', 'true');
    
    const response = await axios.post(
      `${apiUrl}/speech-to-text`,
      formData,
      {
        headers: {
          'xi-api-key': apiKey,
          'Accept': 'application/json',
          ...formData.getHeaders()
        },
        timeout: 300000, // 5 minutes timeout
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      }
    );

    logger.info('ElevenLabs transcription completed');

    // Transform ElevenLabs response to our format
    const result = response.data;
    
    return {
      language_code: result.language_code || 'en',
      language_probability: result.language_probability || 0.9,
      text: result.text || '',
      words: result.words || [],
      sentences: result.sentences || []
    };

  } catch (error) {
    logger.error('ElevenLabs transcription failed:', error);
    
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const errorData = error.response?.data;
      let message = 'Unknown error';
      
      if (errorData) {
        if (typeof errorData === 'object') {
          message = errorData.detail?.message || errorData.message || JSON.stringify(errorData);
        } else {
          message = String(errorData);
        }
      } else {
        message = error.message;
      }
      
      logger.error('ElevenLabs API response:', errorData);
      throw new Error(`ElevenLabs API error (${status}): ${message}`);
    }
    
    throw new Error(`Transcription failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
