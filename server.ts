import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import { createServer as createViteServer } from 'vite';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import { COMPLAINT_CATEGORIES } from './src/data/officialHostels';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseConfig: FirebaseAppletConfig = { projectId: '' };
if (fs.existsSync(configPath)) {
  try {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
  } catch {
    // ignore malformed config at boot
  }
}

const adminApp =
  firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseConfig.projectId })
    : null;

const adminAuth = adminApp ? getAuth(adminApp) : null;

const SESSION_SIGNING_KEY =
  process.env.WARDEN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory claimed scrypt passcode (when WARDEN_PORTAL_PASSCODE env var is unset)
let claimedWardenPasscodeHash: { salt: string; hash: string } | null = null;

// Short-lived idempotency cache to prevent duplicate complaint submissions on double-click
const idempotencyCache = new Map<
  string,
  { referenceNumber: string; complaintId: string; expiresAt: number }
>();

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of idempotencyCache.entries()) {
    if (value.expiresAt < now) idempotencyCache.delete(key);
  }
}, 60_000).unref();

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!adminAuth) {
    res.status(503).json({ error: 'Authentication service is not initialized.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Verified institutional or Google email is required.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Authentication session expired or invalid.' });
  }
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

function generateComplaintReference(): string {
  const year = new Date().getFullYear();
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `BEC-HC-${year}-${code}`;
}

function generateSafeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(9).toString('hex')}`;
}

function hashPasscodeScrypt(passcode: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasscodeMatch(passcode: string): boolean {
  const envPasscode = (process.env.WARDEN_PORTAL_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (!claimedWardenPasscodeHash) return false;
  const candidate = hashPasscodeScrypt(passcode, claimedWardenPasscodeHash.salt);
  const a = Buffer.from(candidate.hash, 'hex');
  const b = Buffer.from(claimedWardenPasscodeHash.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function signWardenSession(uid: string, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      email,
      iat: Date.now(),
      exp: Date.now() + 8 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false, // Required for AI Studio iframe preview
    })
  );

  app.use(express.json({ limit: '512kb' }));

  const generalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a moment and try again.' },
  });

  const complaintLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Complaint submission rate limit reached. Please wait a few minutes.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait 15 minutes.' },
  });

  app.use('/api', generalApiLimiter);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024,
      files: 1,
    },
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      notifications: {
        emailConfigured: Boolean(process.env.EMAIL_WEBHOOK_URL),
        smsConfigured: Boolean(process.env.SMS_PROVIDER_URL),
      },
    });
  });

  // Server-side complaint validation & unique reference generation
  app.post(
    '/api/complaints/prepare',
    complaintLimiter,
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const uid = req.user!.uid;
      const body = (req.body || {}) as Record<string, unknown>;

      const idempotencyKey = sanitizeText(body.idempotencyKey, 80);
      if (idempotencyKey) {
        const cacheKey = `${uid}:${idempotencyKey}`;
        const existing = idempotencyCache.get(cacheKey);
        if (existing && existing.expiresAt > Date.now()) {
          res.json({
            complaintId: existing.complaintId,
            referenceNumber: existing.referenceNumber,
            deduplicated: true,
          });
          return;
        }
      }

      const hostelId = sanitizeText(body.hostelId, 64);
      const roomNumber = sanitizeText(body.roomNumber, 20);
      const category = sanitizeText(body.category, 64);
      const subcategory = sanitizeText(body.subcategory, 80);
      const subject = sanitizeText(body.subject, 140);
      const description = sanitizeText(body.description, 2500);
      const priority = sanitizeText(body.priority, 16);

      if (!hostelId || !/^[a-zA-Z0-9_-]{2,64}$/.test(hostelId)) {
        res.status(400).json({ error: 'Please select a valid hostel block.' });
        return;
      }
      if (!roomNumber) {
        res.status(400).json({ error: 'Room number is required.' });
        return;
      }
      const allowedCategories = new Set(COMPLAINT_CATEGORIES.map((c) => c.category));
      if (!allowedCategories.has(category)) {
        res.status(400).json({ error: 'Please choose a valid complaint category.' });
        return;
      }
      if (subject.length < 3) {
        res.status(400).json({ error: 'Complaint subject must be at least 3 characters.' });
        return;
      }
      if (description.length < 10) {
        res.status(400).json({ error: 'Please provide at least 10 characters describing the issue.' });
        return;
      }
      if (!['Normal', 'Important', 'Urgent'].includes(priority)) {
        res.status(400).json({ error: 'Invalid complaint priority.' });
        return;
      }

      const complaintId = generateSafeId('cmp');
      const referenceNumber = generateComplaintReference();

      if (idempotencyKey) {
        idempotencyCache.set(`${uid}:${idempotencyKey}`, {
          complaintId,
          referenceNumber,
          expiresAt: Date.now() + 120_000,
        });
      }

      res.json({
        complaintId,
        referenceNumber,
        sanitized: {
          hostelId,
          roomNumber,
          category,
          subcategory,
          subject,
          description,
          priority,
        },
      });
    }
  );

  // Server-side image validation, EXIF/location metadata stripping & optimization
  app.post(
    '/api/attachments/process',
    complaintLimiter,
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      upload.single('photo')(req, res, async (uploadErr: unknown) => {
        if (uploadErr) {
          const msg =
            uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
              ? 'Photograph exceeds the 5 MB file size limit.'
              : 'Invalid file upload request.';
          res.status(400).json({ error: msg });
          return;
        }
        if (!req.file || !req.file.buffer) {
          res.status(400).json({ error: 'No image file provided.' });
          return;
        }

        try {
          const meta = await sharp(req.file.buffer, { failOn: 'error' }).metadata();
          if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) {
            res.status(400).json({
              error: 'Unsupported image content. Only valid JPG, JPEG, PNG, or WebP files are accepted.',
            });
            return;
          }

          // Auto-orient based on EXIF orientation, then strip ALL metadata (GPS, EXIF, IPTC, XMP)
          let quality = 80;
          let processed = await sharp(req.file.buffer)
            .rotate()
            .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
            .webp({ quality })
            .toBuffer({ resolveWithObject: true });

          if (processed.data.byteLength > 680_000) {
            quality = 65;
            processed = await sharp(req.file.buffer)
              .rotate()
              .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
              .webp({ quality })
              .toBuffer({ resolveWithObject: true });
          }

          if (processed.data.byteLength > 740_000) {
            res.status(400).json({
              error: 'Image remained too large after compression. Please upload a clearer or smaller photograph.',
            });
            return;
          }

          res.json({
            attachmentId: generateSafeId('att'),
            mimeType: 'image/webp',
            fileSize: processed.data.byteLength,
            width: processed.info.width,
            height: processed.info.height,
            metadataStripped: true,
            base64: processed.data.toString('base64'),
          });
        } catch {
          res.status(400).json({
            error: 'Could not verify valid image contents. Please upload an uncorrupted JPG, PNG, or WebP image.',
          });
        }
      });
    }
  );

  // Warden Portal Secondary Passcode Gate (Env override or First-Run Claim)
  app.get('/api/warden/passcode-status', (_req, res) => {
    const envConfigured = Boolean((process.env.WARDEN_PORTAL_PASSCODE || '').trim());
    res.json({
      configured: envConfigured || Boolean(claimedWardenPasscodeHash),
      source: envConfigured ? 'env' : claimedWardenPasscodeHash ? 'claimed' : 'unclaimed',
    });
  });

  app.post(
    '/api/warden/claim-passcode',
    authLimiter,
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if ((process.env.WARDEN_PORTAL_PASSCODE || '').trim()) {
        res.status(409).json({ error: 'Warden portal passcode is managed by environment secrets.' });
        return;
      }
      if (claimedWardenPasscodeHash) {
        res.status(409).json({ error: 'Initial warden portal passcode has already been claimed.' });
        return;
      }
      const email = (req.user?.email || '').toLowerCase();
      if (email !== 'ishu.rajput7734@gmail.com') {
        res.status(403).json({
          error: 'Only the Chief Warden bootstrap administrator can claim the initial portal passcode.',
        });
        return;
      }
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
      if (passcode.length < 8 || passcode.length > 64) {
        res.status(400).json({ error: 'Passcode must be between 8 and 64 characters.' });
        return;
      }
      claimedWardenPasscodeHash = hashPasscodeScrypt(passcode);
      const token = signWardenSession(req.user!.uid, email);
      res.json({ claimed: true, wardenSessionToken: token });
    }
  );

  app.post(
    '/api/warden/verify-passcode',
    authLimiter,
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
      if (!passcode) {
        res.status(400).json({ error: 'Passcode is required.' });
        return;
      }
      if (!verifyPasscodeMatch(passcode)) {
        res.status(401).json({ error: 'Incorrect warden portal passcode.' });
        return;
      }
      const token = signWardenSession(req.user!.uid, (req.user?.email || '').toLowerCase());
      res.json({ verified: true, wardenSessionToken: token });
    }
  );

  // Optional Real External Email/SMS Notification Dispatch (Never fabricates delivery)
  app.post(
    '/api/notifications/dispatch-external',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const referenceNumber = sanitizeText(body.referenceNumber, 24);
      const status = sanitizeText(body.status, 32);
      const recipientEmail = sanitizeText(body.recipientEmail, 120);
      const recipientMobile = sanitizeText(body.recipientMobile, 16);

      if (!/^BEC-HC-[0-9]{4}-[A-Z0-9]{6,10}$/.test(referenceNumber)) {
        res.status(400).json({ error: 'Invalid complaint reference number.' });
        return;
      }

      const emailWebhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
      const smsProviderUrl = (process.env.SMS_PROVIDER_URL || '').trim();

      let emailSent = false;
      let smsSent = false;
      const errors: string[] = [];

      // Safe SMS copy: never include complaint descriptions or attachments
      const safeMessage = `BEC HostelCare: Complaint ${referenceNumber} status updated to ${status}. Sign in to BEC HostelCare to view details.`;

      if (emailWebhookUrl && recipientEmail) {
        try {
          const resp = await fetch(emailWebhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(process.env.EMAIL_WEBHOOK_API_KEY
                ? { Authorization: `Bearer ${process.env.EMAIL_WEBHOOK_API_KEY}` }
                : {}),
            },
            body: JSON.stringify({
              to: recipientEmail,
              subject: `BEC HostelCare Update — ${referenceNumber}`,
              text: safeMessage,
            }),
          });
          emailSent = resp.ok;
          if (!resp.ok) errors.push(`Email gateway responded ${resp.status}`);
        } catch {
          errors.push('Email gateway unreachable');
        }
      }

      if (smsProviderUrl && recipientMobile) {
        try {
          const resp = await fetch(smsProviderUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(process.env.SMS_PROVIDER_API_KEY
                ? { Authorization: `Bearer ${process.env.SMS_PROVIDER_API_KEY}` }
                : {}),
            },
            body: JSON.stringify({
              to: recipientMobile,
              message: safeMessage,
            }),
          });
          smsSent = resp.ok;
          if (!resp.ok) errors.push(`SMS gateway responded ${resp.status}`);
        } catch {
          errors.push('SMS gateway unreachable');
        }
      }

      res.json({
        configured: {
          email: Boolean(emailWebhookUrl),
          sms: Boolean(smsProviderUrl),
        },
        emailSent,
        smsSent,
        errors,
      });
    }
  );

  // Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BEC HostelCare server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
