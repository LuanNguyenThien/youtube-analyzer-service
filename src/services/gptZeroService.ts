import axios from 'axios';
import { logger } from '../utils/logger';

export interface GPTZeroResponse {
  ai_probability: number;
  confidence: number;
  prediction: 'AI' | 'Human' | 'Mixed';
}

export async function analyzeTextWithGPTZero(text: string): Promise<GPTZeroResponse> {
  try {
    const apiKey = process.env.GPTZERO_API_KEY;
    const apiUrl = process.env.GPTZERO_API_URL || 'https://api.gptzero.me/v2';

    if (!apiKey) {
      throw new Error('GPTZero API key not configured');
    }

    if (!text || text.trim().length === 0) {
      return {
        ai_probability: 0,
        confidence: 0,
        prediction: 'Human'
      };
    }

    const response = await axios.post(
      `${apiUrl}/predict/text`,
      {
        document: text,
        version: '2024-01-09'
      },
      {
        headers: {
          'accept': 'application/json',
          'X-Api-Key': apiKey,
          'Content-Type': 'application/json'
        },
        timeout: 30000 // 30 seconds timeout
      }
    );

    const result = response.data;
    
    logger.debug('GPTZero analysis completed', { 
      textLength: text.length,
      aiProbability: result.documents?.[0]?.average_generated_prob
    });

    // Extract AI probability from response
    const aiProbability = result.documents?.[0]?.average_generated_prob || 0;
    
    return {
      ai_probability: Math.round(aiProbability * 100) / 100, // Round to 2 decimal places
      confidence: result.documents?.[0]?.confidence || 0,
      prediction: aiProbability > 0.5 ? 'AI' : 'Human'
    };

  } catch (error) {
    logger.error('GPTZero analysis failed:', error);
    
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const message = error.response?.data?.message || error.message;
      
      // Handle rate limiting
      if (status === 429) {
        logger.warn('GPTZero rate limit exceeded, returning default values');
        return {
          ai_probability: 0,
          confidence: 0,
          prediction: 'Human'
        };
      }
      
      throw new Error(`GPTZero API error (${status}): ${message}`);
    }
    
    throw new Error(`GPTZero analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}
