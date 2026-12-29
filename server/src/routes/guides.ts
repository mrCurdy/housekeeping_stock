import { Router } from 'express';
import {
  guideCreateSchema,
  guideImageSchema,
  guidePatchSchema,
  idOrderSchema,
  topicCreateSchema,
  topicPatchSchema,
  type GuideCreateInput,
  type GuideImageCreateInput,
  type GuidePatchInput,
  type IdOrderInput,
  type TopicCreateInput,
  type TopicPatchInput,
} from '@app/shared';
import { allow } from '../auth/middleware';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { found, param } from '../lib/params';
import { validateBody } from '../middleware/validate';

/** The largest full image the browser may upload (base64 in JSON); the client resizes to ≤ 2560 px. */
export const GUIDE_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The image format from its first bytes (JPEG, PNG, WebP), or null. */
function imageMime(bytes: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'image/jpeg';
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return 'image/webp';
  return null;
}

/** Base64 → bytes, checking the magic bytes of `what`; 400 when it isn't JPEG, PNG or WebP. */
function decodeImage(data: string, what: string): { bytes: Buffer; mime: string } {
  const bytes = Buffer.from(data, 'base64');
  const mime = imageMime(bytes);
  if (!mime) throw HttpError.badRequest(`${what} is not a JPEG, PNG or WebP image`);
  return { bytes, mime };
}

/**
 * Guides (`guides` reads, `guidesEdit` edits): guides and their topics, photo images (uploaded as
 * base64 JSON, served with an immutable private cache header) — `/guides`, `/guide-topics`,
 * `/guide-images`. Read marks and task links live on `/me` and `/team`.
 */
export function guidesRouter({ db }: AppContext) {
  const r = Router();
  const read = allow('guides');
  const edit = allow('guidesEdit');

  r.get('/guides', read, async (_req, res) => {
    res.json(await db.guides.list());
  });

  r.post('/guides', edit, validateBody(guideCreateSchema), async (req, res) => {
    res.status(201).json(await db.guides.createGuide(req.body as GuideCreateInput));
  });

  r.put('/guides/order', edit, validateBody(idOrderSchema), async (req, res) => {
    res.json(await db.guides.orderGuides((req.body as IdOrderInput).ids));
  });

  r.patch('/guides/:id', edit, validateBody(guidePatchSchema), async (req, res) => {
    res.json(
      found(
        await db.guides.patchGuide(param(req, 'id'), req.body as GuidePatchInput),
        'Guide',
      ),
    );
  });

  r.delete('/guides/:id', edit, async (req, res) => {
    found(await db.guides.deleteGuide(param(req, 'id')), 'Guide');
    res.status(204).end();
  });

  r.put('/guides/:id/topics/order', edit, validateBody(idOrderSchema), async (req, res) => {
    res.json(
      found(
        await db.guides.orderTopics(param(req, 'id'), (req.body as IdOrderInput).ids),
        'Guide',
      ),
    );
  });

  r.post('/guides/:id/topics', edit, validateBody(topicCreateSchema), async (req, res) => {
    res.status(201).json(
      found(
        await db.guides.createTopic(param(req, 'id'), req.body as TopicCreateInput),
        'Guide',
      ),
    );
  });

  r.patch('/guide-topics/:id', edit, validateBody(topicPatchSchema), async (req, res) => {
    res.json(
      found(
        await db.guides.patchTopic(param(req, 'id'), req.body as TopicPatchInput),
        'Topic',
      ),
    );
  });

  r.delete('/guide-topics/:id', edit, async (req, res) => {
    found(await db.guides.deleteTopic(param(req, 'id')), 'Topic');
    res.status(204).end();
  });

  r.post('/guide-images', edit, validateBody(guideImageSchema), async (req, res) => {
    const input = req.body as GuideImageCreateInput;
    const full = decodeImage(input.full, 'Image');
    const thumb = decodeImage(input.thumb, 'Thumbnail');
    if (full.bytes.length > GUIDE_IMAGE_MAX_BYTES)
      throw HttpError.badRequest('Image is larger than 8 MB');
    if (full.mime !== thumb.mime)
      throw HttpError.badRequest('Image and thumbnail must be the same format');
    res.status(201).json(
      await db.guides.addImage({
        mime: full.mime,
        w: input.w,
        h: input.h,
        data: full.bytes,
        thumb: thumb.bytes,
      }),
    );
  });

  r.get('/guide-images/:id', read, async (req, res) => {
    const size = req.query.size === 'thumb' ? 'thumb' : 'full';
    const image = found(await db.guides.getImage(param(req, 'id'), size), 'Image');
    res.setHeader('Content-Type', image.mime);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(Buffer.from(image.data));
  });

  return r;
}
