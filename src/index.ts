import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { createServer } from 'http';
import { logger } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { setupDirectories } from './utils/fileSystem';
import analyzeRouter from './routes/analyze';
import resultRouter from './routes/result';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/screenshots', express.static(path.join(__dirname, '../screenshots')));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/', express.static(path.join(__dirname, '../public')));

// Routes
app.use('/analyze', analyzeRouter);
app.use('/result', resultRouter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'YouTube Analyzer Service',
    version: '1.0.0',
    description: 'Node.js TypeScript service for YouTube analysis',
    endpoints: {
      analyze: '/analyze',
      result: '/result/:id',
      health: '/health'
    }
  });
});

// Error handling middleware
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.originalUrl} not found`
  });
});

// Initialize server
async function startServer() {
  try {
    // Setup required directories
    await setupDirectories();
    
    const server = createServer(app);
    
    server.listen(Number(PORT), '0.0.0.0', () => {
      logger.info(`YouTube Analyzer Service started on port ${PORT}`);
      logger.info(`Environment: ${process.env.CORS_ORIGIN || 'development'}`);
      logger.info(`Health check: http://0.0.0.0:${PORT}/health`);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        process.exit(0);
      });
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

export default app;
