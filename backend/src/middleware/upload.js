import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.txt', '.md', '.rtf',
  '.zip', '.tar', '.gz',
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.c', '.cpp', '.html', '.css', '.json', '.csv',
]);

/**
 * Creates a configured multer upload middleware for assignment submissions.
 */
export function createUploadMiddleware(uploadDir) {
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      cb(null, uniqueName);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(new Error(`Unsupported file type: ${ext || 'unknown'}`));
      }
      return cb(null, true);
    },
  });
}
