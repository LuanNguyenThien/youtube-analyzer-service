import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { analyzeYouTubeVideo } from '../services/youtubeAnalyzer';
import { createError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

const router = express.Router();

// Configure multer for form uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024 // 1MB limit for form data
  }
});

interface AnalyzeRequest {
  url?: string;
}

// POST /analyze - Analyze YouTube video from form or JSON
router.post('/', upload.none(), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { url }: AnalyzeRequest = req.body;

    if (!url) {
      throw createError('YouTube URL is required', 400);
    }

    // Validate YouTube URL
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+/;
    if (!youtubeRegex.test(url)) {
      throw createError('Invalid YouTube URL', 400);
    }

    // Generate unique analysis ID
    const analysisId = uuidv4();
    
    logger.info(`Starting analysis for video: ${url}`, { analysisId });

    // Start analysis process (async)
    analyzeYouTubeVideo(url, analysisId).catch((error: Error) => {
      logger.error(`Analysis failed for ${analysisId}:`, error);
    });

    // Return analysis ID immediately
    res.status(202).json({
      message: 'Analysis started',
      analysisId,
      status: 'processing',
      resultUrl: `/result/${analysisId}`
    });

  } catch (error) {
    next(error);
  }
});

export default router;
