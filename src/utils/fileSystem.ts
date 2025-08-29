import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const mkdir = promisify(fs.mkdir);
const access = promisify(fs.access);

export const setupDirectories = async (): Promise<void> => {
  const directories = [
    process.env.UPLOAD_DIR || './uploads',
    process.env.RESULTS_DIR || './results',
    process.env.SCREENSHOTS_DIR || './screenshots',
    './logs'
  ];

  for (const dir of directories) {
    try {
      await access(dir);
    } catch {
      await mkdir(dir, { recursive: true });
    }
  }
};

export const ensureDirectoryExists = async (dirPath: string): Promise<void> => {
  try {
    await access(dirPath);
  } catch {
    await mkdir(dirPath, { recursive: true });
  }
};

export const getFilePath = (directory: string, filename: string): string => {
  return path.join(directory, filename);
};

export const generateUniqueFilename = (originalName: string, extension?: string): string => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 15);
  const ext = extension || path.extname(originalName);
  const name = path.basename(originalName, path.extname(originalName));
  
  return `${name}_${timestamp}_${random}${ext}`;
};
