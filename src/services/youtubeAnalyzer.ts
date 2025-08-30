import puppeteer, { Browser, Page } from 'puppeteer';
import ytdl from '@distube/ytdl-core';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { logger } from '../utils/logger';
import { generateUniqueFilename, getFilePath, ensureDirectoryExists } from '../utils/fileSystem';
import { transcribeAudio } from './elevenLabsService';
import { splitIntoSentences, analyzeWithGemini } from './geminiZeroService';

const writeFile = promisify(fs.writeFile);

export interface AnalysisResult {
  id: string;
  status: 'processing' | 'completed' | 'failed';
  url: string;
  timestamp: string;
  transcript?: TranscriptResult;
  screenshot?: string;
  error?: string;
}

export interface TranscriptResult {
  text: string;
  language_code: string;
  language_probability: number;
  words: TranscriptWord[];
  sentences: TranscriptSentence[];
}

export interface TranscriptWord {
  text: string;
  start: number;
  end: number;
  type: 'word' | 'audio_event' | 'spacing';
  speaker_id?: string;
  logprob?: number;
}

export interface TranscriptSentence {
  text: string;
  start_time: number;
  end_time: number;
  speaker?: string;
  ai_probability?: number | null;
}

export interface TranscriptSegment {
  text: string;
  start_time: number;
  end_time: number;
  speaker?: string;
  ai_probability?: number | null;
}

export async function analyzeYouTubeVideo(url: string, analysisId: string): Promise<void> {
  try {
    logger.info(`Starting YouTube analysis for ${analysisId}`, { url });

    // Initialize result
    const result: AnalysisResult = {
      id: analysisId,
      status: 'processing',
      url,
      timestamp: new Date().toISOString()
    };

    await saveResult(analysisId, result);

    // Step 1: Verify video with Puppeteer and take screenshot
    logger.info(`Step 1: Taking screenshot for ${analysisId}`);
    const screenshotPath = await takeVideoScreenshot(url, analysisId);
    result.screenshot = screenshotPath;
    await saveResult(analysisId, result);

    // Step 2: Download audio
    logger.info(`Step 2: Downloading audio for ${analysisId}`);
    const audioPath = await downloadAndConvertAudio(url, analysisId);

    // Step 3: Transcribe with ElevenLabs
    logger.info(`Step 3: Transcribing audio for ${analysisId}`);
    const transcript = await transcribeAudio(audioPath);

    // Step 4: Analyze with GPTZero
    logger.info(`Step 4: Analyzing with GPTZero for ${analysisId}`);
    const enhancedTranscript = await enhanceTranscriptWithAIAnalysis(transcript);

    // Step 5: Save final result
    result.status = 'completed';
    result.transcript = enhancedTranscript;
    await saveResult(analysisId, result);

    logger.info(`Analysis completed successfully for ${analysisId}`);

    // Cleanup temporary files
    await cleanupTempFiles(audioPath);

  } catch (error) {
    logger.error(`Analysis failed for ${analysisId}:`, error);
    
    const errorResult: AnalysisResult = {
      id: analysisId,
      status: 'failed',
      url,
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
    
    await saveResult(analysisId, errorResult);
  }
}

async function takeVideoScreenshot(url: string, analysisId: string): Promise<string> {
  let browser: Browser | null = null;
  let page: Page | null = null;

  try {
    const headless = process.env.PUPPETEER_HEADLESS !== 'false' ? 'new' : false;
    const timeout = parseInt(process.env.PUPPETEER_TIMEOUT || '30000');
    const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/google-chrome-stable';

    logger.info(`Using Chrome at: ${executablePath}`);

    // Parse additional args from environment
    const additionalArgs = process.env.PUPPETEER_ARGS ? 
      process.env.PUPPETEER_ARGS.split(',').map(arg => arg.trim()) : [];

    const defaultArgs = [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--disable-web-security',
      '--disable-features=VizDisplayCompositor',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-features=TranslateUI',
      '--disable-ipc-flooding-protection',
      '--single-process'
    ];

    browser = await puppeteer.launch({
      headless,
      executablePath,
      args: [...defaultArgs, ...additionalArgs],
      timeout
    });

    page = await browser.newPage();
    
    // Disable CSP to avoid inline script warnings
    await page.setBypassCSP(true);
    
    // Enable request interception to modify CSP headers
    await page.setRequestInterception(true);
    
    page.on('request', (request) => {
      // Continue all requests without modification
      request.continue();
    });
    
    page.on('response', async (response) => {
      // Log and ignore CSP violations
      const headers = response.headers();
      if (headers['content-security-policy']) {
        // CSP header detected, but we bypass it
      }
    });
    
    // Suppress console errors and warnings
    page.on('console', (msg) => {
      if (msg.type() === 'warning' || msg.type() === 'error') {
        const text = msg.text();
        // Only log non-CSP related errors
        if (!text.includes('Content Security Policy') && 
            !text.includes('script-src') && 
            !text.includes('unsafe-inline')) {
          logger.debug(`Browser ${msg.type()}: ${text}`);
        }
      }
    });
    
    // Suppress page errors
    page.on('pageerror', (error) => {
      // Log only critical errors, ignore CSP violations
      if (!error.message.includes('Content Security Policy') &&
          !error.message.includes('script-src') &&
          !error.message.includes('unsafe-inline')) {
        logger.warn('Page error:', error.message);
      }
    });
    
    await page.setViewport({ width: 1280, height: 720 });

    // Navigate to YouTube video with additional options
    await page.goto(url, { 
      waitUntil: 'networkidle2', 
      timeout,
      // Ignore certificate errors and CSP
    });

    // Wait for video player to load
    await page.waitForSelector('video', { timeout });

    // Try to click play button if video is paused
    try {
      const playButton = await page.$('button[aria-label*="Play"]');
      if (playButton) {
        await playButton.click();
        await page.waitForTimeout(3000); // Wait for playback to start
      }
    } catch (playError) {
      logger.warn('Could not click play button, video might already be playing');
    }

    // Take screenshot
    const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';
    await ensureDirectoryExists(screenshotsDir);
    
    const screenshotFilename = generateUniqueFilename(`${analysisId}_screenshot`, '.png');
    const screenshotPath = getFilePath(screenshotsDir, screenshotFilename);
    
    await page.screenshot({
      path: screenshotPath,
      fullPage: false,
      clip: { x: 0, y: 0, width: 1280, height: 720 }
    });

    return screenshotPath;

  } finally {
    if (page) await page.close();
    if (browser) await browser.close();
  }
}

async function downloadAndConvertAudio(url: string, analysisId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const uploadsDir = process.env.UPLOAD_DIR || './uploads';
      const audioFilename = generateUniqueFilename(`${analysisId}_audio`, '.wav');
      const audioPath = getFilePath(uploadsDir, audioFilename);

      // Verify video exists and get info first
      ytdl.getInfo(url).then((info) => {
        logger.info(`Video found: ${info.videoDetails.title}`);
        
        // Get audio stream from YouTube with better options
        const audioStream = ytdl(url, {
          quality: 'highestaudio',
          filter: 'audioonly',
          requestOptions: {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
          }
        });

        // Convert to required format using FFmpeg
        const sampleRate = parseInt(process.env.AUDIO_SAMPLE_RATE || '16000');
        const channels = parseInt(process.env.AUDIO_CHANNELS || '1');

        ffmpeg(audioStream)
          .audioCodec('pcm_s16le')
          .audioChannels(channels)
          .audioFrequency(sampleRate)
          .format('wav')
          .on('start', (cmd) => {
            logger.info('FFmpeg started:', cmd);
          })
          .on('progress', (progress) => {
            logger.debug('FFmpeg progress:', progress.percent + '%');
          })
          .on('end', () => {
            logger.info(`Audio conversion completed: ${audioPath}`);
            resolve(audioPath);
          })
          .on('error', (error) => {
            logger.error('FFmpeg error:', error);
            reject(error);
          })
          .save(audioPath);

      }).catch((error) => {
        logger.error('ytdl getInfo error:', error);
        reject(new Error(`Failed to get video info: ${error.message}`));
      });

    } catch (error) {
      reject(error);
    }
  });
}

async function enhanceTranscriptWithAIAnalysis(transcript: TranscriptResult): Promise<TranscriptResult> {
  // const enhancedSentences = await Promise.all(
  //   transcript.sentences.map(async (sentence) => {
  //     try {
  //       const aiAnalysis = await analyzeTextWithGPTZero(sentence.text);
  //       return {
  //         ...sentence,
  //         ai_probability: aiAnalysis.ai_probability
  //       };
  //     } catch (error) {
  //       logger.warn(`GPTZero analysis failed for sentence: ${sentence.text}`, error);
  //       return {
  //         ...sentence,
  //         ai_probability: null
  //       };
  //     }
  //   })
  // );

  // return {
  //   ...transcript,
  //   sentences: enhancedSentences
  // };
  try {
    const sentences = splitIntoSentences(transcript.words);
    const analyzedSentences = await analyzeWithGemini(sentences);

    return {
      ...transcript,
      sentences: analyzedSentences
    };
  } catch (error){
    logger.error('AI analysis failed:', error);
    
    // Fallback: return transcript with empty sentences
    return {
      ...transcript,
      sentences: []
    };
  }
}

async function saveResult(analysisId: string, result: AnalysisResult): Promise<void> {
  const resultsDir = process.env.RESULTS_DIR || './results';
  await ensureDirectoryExists(resultsDir);
  
  const resultPath = getFilePath(resultsDir, `${analysisId}.json`);
  await writeFile(resultPath, JSON.stringify(result, null, 2));
}

async function cleanupTempFiles(audioPath: string): Promise<void> {
  try {
    await promisify(fs.unlink)(audioPath);
    logger.info(`Cleaned up temporary file: ${audioPath}`);
  } catch (error) {
    logger.warn(`Failed to cleanup file ${audioPath}:`, error);
  }
}
