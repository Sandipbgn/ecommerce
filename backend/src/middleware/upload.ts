import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { HttpError } from '../lib/http-error';

export const storageDir = path.resolve(__dirname, '../../storage/uploads');
if (!fs.existsSync(storageDir)) {
  fs.mkdirSync(storageDir, { recursive: true });
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, storageDir);
  },
  filename(_req, file, cb) {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname) || MIME_TO_EXT[file.mimetype] || '';
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

const fileFilter: multer.Options['fileFilter'] = (_req, file, cb) => {
  if (file.mimetype in MIME_TO_EXT) {
    cb(null, true);
  } else {
    cb(new HttpError(400, 'Invalid file type. Only JPEG, JPG, PNG and WEBP are allowed.'));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

/**
 * Multer middleware accepting up to `maxCount` image files under `fieldName`,
 * converting Multer errors into 400 HttpErrors.
 */
export function uploadImages(fieldName = 'images', maxCount = 6): RequestHandler {
  const middleware = upload.array(fieldName, maxCount);
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof HttpError) {
        next(err);
        return;
      }
      if (err instanceof multer.MulterError) {
        next(new HttpError(400, err.message));
        return;
      }
      next(new HttpError(400, err instanceof Error ? err.message : 'File upload failed'));
    });
  };
}

/**
 * Deletes an uploaded image from disk if the URL points inside `/storage/uploads/`.
 */
export async function removeUpload(url?: string | null): Promise<void> {
  if (!url) return;
  const marker = '/storage/uploads/';
  const idx = url.indexOf(marker);
  if (idx === -1) return;

  const rawRelative = url.slice(idx + marker.length).split(/[?#]/)[0];
  if (!rawRelative) return;

  const resolved = path.resolve(storageDir, rawRelative);
  if (!resolved.startsWith(storageDir + path.sep)) return;

  try {
    await fs.promises.unlink(resolved);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }
}

/**
 * Removes any files already saved by multer in the current request (used on validation/DB failures).
 */
export async function cleanupUploadedFiles(files: Express.Multer.File[] | undefined): Promise<void> {
  if (!files || files.length === 0) return;
  await Promise.all(
    files.map((file) =>
      fs.promises.unlink(file.path).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
      }),
    ),
  );
}

/**
 * Express error middleware that cleans up newly uploaded files before forwarding the error.
 */
export const cleanupUploadsOnError: ErrorRequestHandler = (err, req, _res, next) => {
  const files = Array.isArray(req.files) ? req.files : undefined;
  void cleanupUploadedFiles(files).finally(() => next(err));
};
