import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IMPORTED_DIR = path.resolve(process.cwd(), 'public', 'assets', 'imported');
const MAX_IMPORT_BYTES = 150 * 1024 * 1024; // 150 MB cap per asset

const ALLOWED_EXTENSIONS = new Set([
  '.glb',
  '.gltf',
  '.bin',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.hdr',
  '.exr',
  '.zip',
  '.blend',
  '.obj',
  '.mtl',
  '.fbx',
]);

const DRIVE_FILE_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function sanitizeSegment(raw: string): string {
  const cleaned = path.basename(raw.trim()).replace(/[^A-Za-z0-9._-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..' || cleaned.startsWith('.')) {
    return '';
  }
  return cleaned;
}

function sanitizeSubfolder(raw: string): string {
  const parts = raw
    .split(/[\\/]+/)
    .map((seg) => sanitizeSegment(seg))
    .filter(Boolean);
  return parts.join('/');
}

function listImportedFiles(): Array<{ name: string; relativePath: string; size: number; modifiedAt: string }> {
  ensureDir(IMPORTED_DIR);
  const results: Array<{ name: string; relativePath: string; size: number; modifiedAt: string }> = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        const rel = path.relative(IMPORTED_DIR, full).split(path.sep).join('/');
        results.push({
          name: entry.name,
          relativePath: rel,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      }
    }
  };

  walk(IMPORTED_DIR);
  results.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return results;
}

async function startServer(): Promise<void> {
  ensureDir(IMPORTED_DIR);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/drive/imported', (_req, res) => {
    try {
      res.json({ files: listImportedFiles() });
    } catch (err) {
      console.error('Failed to list imported assets:', err);
      res.status(500).json({ error: 'Unable to list imported assets.' });
    }
  });

  app.post('/api/drive/import', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Google Drive access token.' });
        return;
      }
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token || token.length < 16) {
        res.status(401).json({ error: 'Invalid access token.' });
        return;
      }

      const body = req.body as {
        fileId?: unknown;
        fileName?: unknown;
        subfolder?: unknown;
      };

      const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
      const rawName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const rawSubfolder = typeof body.subfolder === 'string' ? body.subfolder.trim() : '';

      if (!DRIVE_FILE_ID_RE.test(fileId)) {
        res.status(400).json({ error: 'Invalid Google Drive file identifier.' });
        return;
      }

      const safeFileName = sanitizeSegment(rawName);
      if (!safeFileName) {
        res.status(400).json({ error: 'Invalid file name.' });
        return;
      }

      const ext = path.extname(safeFileName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        res.status(400).json({
          error: `Unsupported file type (${ext || 'none'}). Supported: glb, gltf, bin, textures, zip, blend, obj, fbx.`,
        });
        return;
      }

      const safeSubfolder = rawSubfolder ? sanitizeSubfolder(rawSubfolder) : '';
      const targetDir = safeSubfolder ? path.resolve(IMPORTED_DIR, safeSubfolder) : IMPORTED_DIR;
      if (targetDir !== IMPORTED_DIR && !targetDir.startsWith(IMPORTED_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target folder.' });
        return;
      }
      const targetPath = path.resolve(targetDir, safeFileName);
      if (!targetPath.startsWith(IMPORTED_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target path.' });
        return;
      }

      // Fixed Google Drive download endpoint constructed strictly from validated fileId
      const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
      const driveResp = await fetch(driveUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (driveResp.status === 401 || driveResp.status === 403) {
        res.status(driveResp.status).json({ error: 'Google Drive authorization expired or denied.' });
        return;
      }
      if (!driveResp.ok) {
        res.status(502).json({ error: `Google Drive download failed (HTTP ${driveResp.status}).` });
        return;
      }

      const contentLengthHeader = driveResp.headers.get('content-length');
      if (contentLengthHeader && Number(contentLengthHeader) > MAX_IMPORT_BYTES) {
        res.status(413).json({ error: 'File exceeds the 150 MB import limit.' });
        return;
      }

      const reader = driveResp.body?.getReader();
      if (!reader) {
        res.status(502).json({ error: 'Empty response stream from Google Drive.' });
        return;
      }

      const chunks: Buffer[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_IMPORT_BYTES) {
            await reader.cancel();
            res.status(413).json({ error: 'File exceeds the 150 MB import limit.' });
            return;
          }
          chunks.push(Buffer.from(value));
        }
      }

      ensureDir(targetDir);
      fs.writeFileSync(targetPath, Buffer.concat(chunks));

      const relPath = path.relative(IMPORTED_DIR, targetPath).split(path.sep).join('/');
      res.json({
        ok: true,
        file: {
          name: safeFileName,
          relativePath: relPath,
          size: totalBytes,
          publicUrl: `/assets/imported/${relPath}`,
        },
      });
    } catch (err) {
      console.error('Drive import error:', err);
      res.status(500).json({ error: 'Failed to import file from Google Drive.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mournhouse server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
