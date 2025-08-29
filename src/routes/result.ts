import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { createError } from '../middleware/errorHandler';
import { logger } from '../utils/logger';

const router = express.Router();
const readFile = promisify(fs.readFile);
const access = promisify(fs.access);

interface AnalysisResult {
  id: string;
  status: 'processing' | 'completed' | 'failed';
  url?: string;
  timestamp?: string;
  transcript?: any;
  screenshot?: string;
  error?: string;
}

// GET /result/:id - Get analysis result
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    
    if (!id) {
      throw createError('Analysis ID is required', 400);
    }

    const resultsDir = process.env.RESULTS_DIR || './results';
    const resultFile = path.join(resultsDir, `${id}.json`);

    try {
      await access(resultFile);
      const resultData = await readFile(resultFile, 'utf-8');
      const result: AnalysisResult = JSON.parse(resultData);
      
      logger.info(`Result retrieved for analysis: ${id}`);
      res.json(result);
      
    } catch (fileError) {
      // Check if analysis is still processing
      logger.warn(`Result file not found for analysis: ${id}`);
      res.status(202).json({
        id,
        status: 'processing',
        message: 'Analysis is still in progress. Please check back later.'
      });
    }

  } catch (error) {
    next(error);
  }
});

export default router;
