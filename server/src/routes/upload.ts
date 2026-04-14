import { Router, type Response } from 'express';
import multer from 'multer';
import { supabaseAdmin } from '../lib/supabase';
import { authenticate } from '../middleware/auth';
import type { AuthRequest } from '../types';

const router = Router();

// Keep uploaded files in memory (no disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed'));
      return;
    }
    cb(null, true);
  },
});

// ── POST /api/upload ──────────────────────────────────────────────────────────
// Form fields:
//   file   — the image binary (multipart)
//   bucket — Supabase Storage bucket name (e.g. "product-images")
//   path   — storage path within the bucket (e.g. "biz123/product_1.jpg")
router.post(
  '/',
  authenticate,
  upload.single('file'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const { bucket, path } = req.body as { bucket: string; path: string };

      if (!bucket || !path) {
        res.status(400).json({ error: 'bucket and path are required' });
        return;
      }

      const { data, error } = await supabaseAdmin.storage
        .from(bucket)
        .upload(path, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: true,
        });

      if (error) throw error;

      const {
        data: { publicUrl },
      } = supabaseAdmin.storage.from(bucket).getPublicUrl(data.path);

      res.json({ url: publicUrl });
    } catch (err: unknown) {
      res.status(500).json({ error: (err as Error).message });
    }
  },
);

export default router;
