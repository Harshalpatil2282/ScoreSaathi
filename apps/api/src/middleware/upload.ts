import multer from 'multer';
import { env } from '../config/env.js';
import { BadRequestError } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_PDF_UPLOAD_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfExt) {
      cb(new BadRequestError('Only PDF files (.pdf) are allowed.', 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

export const uploadPdfMiddleware = upload.single('file');

export function verifyPdfMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}
