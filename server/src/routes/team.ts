import { Router } from 'express';
import {
  type DayTaskCreateInput,
  dayTaskCreateSchema,
  type DayTaskMoveInput,
  dayTaskMoveSchema,
  type DoneInput,
  doneSchema,
  type IdOrderInput,
  idOrderSchema,
  type MemberCreateInput,
  memberCreateSchema,
  type MemberPatchInput,
  memberPatchSchema,
  type MemberPinInput,
  memberPinSchema,
  type ScheduleInput,
  scheduleSchema,
  type TemplateInput,
  type TemplatePatchInput,
  templatePatchSchema,
  templateSchema,
} from '@app/shared';
import { assertPinFree, hashPin } from '../auth/pins';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { dateParam, found, param } from '../lib/params';
import { validateBody } from '../middleware/validate';

/**
 * The Team stage (mounted with `allow('team')`). Members: POST /members { name, pin } ·
 * PATCH /members/:id { name?, archived? } · PUT /members/:id/pin { pin } · DELETE /members/:id ·
 * PUT /members/order { ids }. Library: POST /templates · PATCH /templates/:id · DELETE
 * /templates/:id · PUT /templates/order { ids }. Days: POST /days/:date/tasks (`count` → an array of copies) · PATCH
 * /days/:date/tasks/:id { memberId, index? } · PUT /days/:date/tasks/:id/done { done } · DELETE
 * /days/:date/tasks/:id. Schedule: PUT /schedule/:memberId/:date { hours }.
 */
export function teamRouter({ db }: AppContext) {
  const r = Router();

  /** Tasks can go only to an active member: unknown or archived → 400. */
  const assertActiveMember = async (id: string) => {
    const member = await db.team.member(id);
    if (!member) throw HttpError.badRequest('Unknown member');
    if (member.archived) throw HttpError.badRequest('This member is archived');
  };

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

  // The task library.
  r.post('/templates', validateBody(templateSchema), async (req, res) => {
    res.status(201).json(await db.team.addTemplate(req.body as TemplateInput));
  });

  r.put('/templates/order', validateBody(idOrderSchema), async (req, res) => {
    res.json(await db.team.orderTemplates((req.body as IdOrderInput).ids));
  });

  r.patch('/templates/:id', validateBody(templatePatchSchema), async (req, res) => {
    const patch = req.body as TemplatePatchInput;
    res.json(found(await db.team.patchTemplate(param(req, 'id'), patch), 'Template'));
  });

  /** Day tasks copied from it stay. */
  r.delete('/templates/:id', async (req, res) => {
    found(await db.team.removeTemplate(param(req, 'id')), 'Template');
    res.status(204).end();
  });

  // A day's tasks (copies of templates), in the pool or with a member.
  r.post('/days/:date/tasks', validateBody(dayTaskCreateSchema), async (req, res) => {
    const date = dateParam(req);
    const { templateId, memberId, index, count } = req.body as DayTaskCreateInput;
    if (memberId) await assertActiveMember(memberId);
    if (count !== undefined) {
      const tasks = await db.team.addDayTasks(date, templateId, count, memberId, index);
      res.status(201).json(found(tasks ?? null, 'Template'));
      return;
    }
    const task = await db.team.addDayTask(date, templateId, memberId, index);
    res.status(201).json(found(task ?? null, 'Template'));
  });

  /** Assign, move to another member, unassign (memberId null) or reorder (index). */
  r.patch('/days/:date/tasks/:id', validateBody(dayTaskMoveSchema), async (req, res) => {
    const date = dateParam(req);
    const { memberId, index } = req.body as DayTaskMoveInput;
    if (memberId) await assertActiveMember(memberId);
    res.json(found(await db.team.moveDayTask(date, param(req, 'id'), memberId, index), 'Task'));
  });

  /** The admin may tick or untick any day. */
  r.put('/days/:date/tasks/:id/done', validateBody(doneSchema), async (req, res) => {
    const date = dateParam(req);
    const { done } = req.body as DoneInput;
    res.json(found(await db.team.setDone(date, param(req, 'id'), done), 'Task'));
  });

  r.delete('/days/:date/tasks/:id', async (req, res) => {
    found(await db.team.removeDayTask(dateParam(req), param(req, 'id')), 'Task');
    res.status(204).end();
  });

  /** Scheduled hours; 0 = off (the entry is removed). */
  r.put('/schedule/:memberId/:date', validateBody(scheduleSchema), async (req, res) => {
    const date = dateParam(req);
    const memberId = param(req, 'memberId');
    found(await db.team.member(memberId), 'Member');
    const { hours } = req.body as ScheduleInput;
    await db.team.setHours(memberId, date, hours);
    res.json({ memberId, date, hours });
  });

  return r;
}
