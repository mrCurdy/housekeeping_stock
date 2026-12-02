import { Router } from 'express';
import {
  type IdOrderInput,
  idOrderSchema,
  type MemberCreateInput,
  memberCreateSchema,
  type MemberPatchInput,
  memberPatchSchema,
  type MemberPinInput,
  memberPinSchema,
} from '@app/shared';
import { assertPinFree, hashPin } from '../auth/pins';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { found, param } from '../lib/params';
import { validateBody } from '../middleware/validate';

/**
 * The Team stage (mounted with `allow('team')`). Members: POST /members { name, pin } ·
 * PATCH /members/:id { name?, archived? } · PUT /members/:id/pin { pin } · DELETE /members/:id ·
 * PUT /members/order { ids }.
 */
export function teamRouter({ db }: AppContext) {
  const r = Router();

  /** A new profile with its own PIN (different from every role's and member's). */
  r.post('/members', validateBody(memberCreateSchema), async (req, res) => {
    const { name, pin } = req.body as MemberCreateInput;
    await assertPinFree(db, pin);
    const hash = await hashPin(pin);
    const member = await db.team.addMember(name);
    await db.auth.setMemberPinHash(member.id, hash);
    res.status(201).json(member);
  });

  r.put('/members/order', validateBody(idOrderSchema), async (req, res) => {
    res.json(await db.team.orderMembers((req.body as IdOrderInput).ids));
  });

  /** Archiving logs the member out (their PIN stops working but stays taken). */
  r.patch('/members/:id', validateBody(memberPatchSchema), async (req, res) => {
    const id = param(req, 'id');
    const member = found(await db.team.patchMember(id, req.body as MemberPatchInput), 'Member');
    if (member.archived) await db.auth.deleteMemberSessions(id);
    res.json(member);
  });

  /** A new personal PIN; the member's devices are logged out. */
  r.put('/members/:id/pin', validateBody(memberPinSchema), async (req, res) => {
    const id = param(req, 'id');
    found(await db.team.member(id), 'Member');
    const { pin } = req.body as MemberPinInput;
    await assertPinFree(db, pin, { member: id });
    await db.auth.setMemberPinHash(id, await hashPin(pin));
    await db.auth.deleteMemberSessions(id);
    res.status(204).end();
  });

  /** 409 while the member has day tasks (history); also deletes their PIN, sessions and schedule. */
  r.delete('/members/:id', async (req, res) => {
    const id = param(req, 'id');
    const done = await db.team.removeMember(id);
    if (done === 'notEmpty') throw HttpError.conflict('This member has task history');
    found(done, 'Member');
    await db.auth.deleteMemberAuth(id);
    res.status(204).end();
  });

  return r;
}
