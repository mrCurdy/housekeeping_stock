import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  type LinkInput,
  linkSchema,
  loginSchema,
  type LoginInput,
  type PinChangeInput,
  pinChangeSchema,
} from '@app/shared';
import { allow, requireAuth } from '../auth/middleware';
import { claimPin, defaultPinRoles, memberForPin, roleForPin } from '../auth/pins';
import { clearSessionCookie, hashToken, newToken, startSession } from '../auth/sessions';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { validateBody } from '../middleware/validate';

/**
 * POST /login { pin } (public, rate-limited; role PINs, then members' PINs) · GET /me · POST /logout ·
 * PUT /pins { role, pin } (admin) · GET /default-pins (admin) · POST /link { token } (public, the QR code's key) ·
 * GET/POST/DELETE /qr (admin).
 */
export function authRouter({ config, db }: AppContext) {
  const r = Router();

  /** 10 wrong PINs per 15 minutes per IP; successful logins don't count. */
  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw HttpError.tooManyRequests('Too many wrong PINs. Try again in 15 minutes.');
    },
  });

  r.post('/login', loginLimit, validateBody(loginSchema), async (req, res) => {
    const { pin } = req.body as LoginInput;
    const role = await roleForPin(db, pin);
    if (role) {
      await startSession(res, config, db, role);
      res.json({ role });
      return;
    }
    const memberId = await memberForPin(db, pin);
    if (!memberId) throw HttpError.unauthorized('Wrong PIN');
    await startSession(res, config, db, 'housekeeper', undefined, memberId);
    res.json({ role: 'housekeeper' });
  });

  /** Opens a housekeeper session from the QR code's token (wrong tokens count towards the limit). */
  r.post('/link', loginLimit, validateBody(linkSchema), async (req, res) => {
    const linkId = await db.auth.qrLinkId(hashToken((req.body as LinkInput).token));
    if (!linkId) throw HttpError.unauthorized('This QR code is no longer valid');
    if (req.sessionHash) await db.auth.deleteSession(req.sessionHash);
    await startSession(res, config, db, 'housekeeper', linkId);
    res.json({ role: 'housekeeper' });
  });

  /**
   * `{ role, member?: { id, name, look? } }`; the member is read live, so a rename shows, and their
   * own colours (`look`) follow them to any device.
   */
  r.get('/me', requireAuth, async (req, res) => {
    const found = req.sessionHash ? await db.auth.session(req.sessionHash) : null;
    if (!found?.member) return void res.json({ role: req.role });
    const look = (await db.team.member(found.member.id))?.look;
    res.json({ role: req.role, member: { ...found.member, ...(look && { look }) } });
  });

  r.post('/logout', async (req, res) => {
    if (req.sessionHash) await db.auth.deleteSession(req.sessionHash);
    clearSessionCookie(res, config);
    res.status(204).end();
  });

  /**
   * Changes a PIN; it must differ from every other role's and every member's. Every device that
   * logged in with it is logged out (for the admin PIN: the other admins, not this one); QR and
   * member sessions stay.
   */
  r.put('/pins', allow('pins'), validateBody(pinChangeSchema), async (req, res) => {
    const { role, pin } = req.body as PinChangeInput;
    await claimPin(db, pin, role, (hash) => db.auth.setPinHash(role, hash));
    await db.auth.deleteSessions(role, role === req.role ? req.sessionHash : undefined);
    res.status(204).end();
  });

  /** The roles still on their built-in PIN (names only, never a PIN). */
  r.get('/default-pins', allow('pins'), async (_req, res) => {
    res.json({ roles: await defaultPinRoles(db) });
  });

  /** Whether a QR code exists (its token is only shown once, when it is made). */
  r.get('/qr', allow('qr'), async (_req, res) => {
    const link = await db.auth.qrLink();
    res.json(link ? { active: true, createdAt: link.createdAt } : { active: false });
  });

  /** Makes a new QR code; the old one and its sessions stop working. */
  r.post('/qr', allow('qr'), async (_req, res) => {
    const token = newToken();
    const { createdAt } = await db.auth.setQrLink(randomUUID(), hashToken(token));
    res.status(201).json({ token, createdAt });
  });

  /** Revokes the QR code and logs out its sessions. */
  r.delete('/qr', allow('qr'), async (_req, res) => {
    await db.auth.deleteQrLink();
    res.status(204).end();
  });

  return r;
}
