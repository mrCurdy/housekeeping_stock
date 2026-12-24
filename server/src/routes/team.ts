import { Router } from 'express';
import {
  addDays,
  formatDate,
  parseDateLocal,
  todayLocal,
  type DayTaskCreateInput,
  type DayTemplateApplyInput,
  dayTemplateApplySchema,
  type DayTemplateCreateInput,
  dayTemplateCreateSchema,
  type DayTemplatePatchInput,
  dayTemplatePatchSchema,
  dayTaskCreateSchema,
  type DayTaskMinutesInput,
  type DayTaskMoveInput,
  type DayTaskPatchInput,
  dayTaskMinutesSchema,
  dayTaskPatchSchema,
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
 * /templates/:id · PUT /templates/order { ids }. Days: POST /days/:date/copy-to-next (the day's tasks → the next day, unassigned) · POST /days/:date/tasks (`count` → an array of copies) · PATCH
 * /days/:date/tasks/:id { memberId, index? } | { roomId } · PUT /days/:date/tasks/:id/done { done } · DELETE
 * /days/:date/tasks/:id. Day templates (#065): POST /day-templates { name, date } · PATCH
 * /day-templates/:id { name?, fromDate? } · DELETE /day-templates/:id · POST
 * /days/:date/apply-template { templateId }. Schedule: PUT /schedule/:memberId/:date { hours }.
 */
export function teamRouter({ db }: AppContext) {
  const r = Router();

  /** A cleaning task without a (still existing) room can't be done → 409. */
  const noRoom = <T>(task: T | 'noRoom'): T => {
    if (task === 'noRoom') throw HttpError.conflict('Room not chosen yet');
    return task;
  };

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
  /** A guide topic link must name an existing topic (`null` clears the link). */
  const checkTopicLink = async (guideTopicId: string | null | undefined) => {
    if (guideTopicId && !(await db.guides.hasTopic(guideTopicId)))
      throw HttpError.notFound('Topic not found');
  };
  r.post('/templates', validateBody(templateSchema), async (req, res) => {
    const input = req.body as TemplateInput;
    await checkTopicLink(input.guideTopicId);
    res.status(201).json(await db.team.addTemplate(input));
  });

  r.put('/templates/order', validateBody(idOrderSchema), async (req, res) => {
    res.json(await db.team.orderTemplates((req.body as IdOrderInput).ids));
  });

  r.patch('/templates/:id', validateBody(templatePatchSchema), async (req, res) => {
    const patch = req.body as TemplatePatchInput;
    await checkTopicLink(patch.guideTopicId);
    res.json(found(await db.team.patchTemplate(param(req, 'id'), patch), 'Template'));
  });

  /** Day tasks copied from it stay. The built-in General cleaning template → 409. */
  r.delete('/templates/:id', async (req, res) => {
    const done = await db.team.removeTemplate(param(req, 'id'));
    if (done === 'builtIn') throw HttpError.conflict("The built-in task can't be deleted");
    found(done, 'Template');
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

  /** Copies the day's tasks to the next day, unassigned (replacing its open tasks) → its tasks. */
  r.post('/days/:date/copy-to-next', async (req, res) => {
    const date = dateParam(req);
    const next = formatDate(addDays(parseDateLocal(date), 1));
    if (next < formatDate(todayLocal())) throw HttpError.badRequest('That day is in the past');
    res.json({ tasks: await db.team.copyDayToNext(date, next) });
  });

  /** A Day template's name is in use → 400 with `details.nameTaken`. */
  const nameFree = <T>(value: T | 'nameTaken'): T => {
    if (value === 'nameTaken')
      throw HttpError.badRequest('A day template with this name exists', { nameTaken: true });
    return value;
  };

  /** Saves the day's tasks as a new named template (the day remembers it) → the template. */
  r.post('/day-templates', validateBody(dayTemplateCreateSchema), async (req, res) => {
    const { name, date } = req.body as DayTemplateCreateInput;
    res.status(201).json(nameFree(await db.team.saveDayTemplate(name, date)));
  });

  /** Rename and/or overwrite its tasks with `fromDate`'s → the template. */
  r.patch('/day-templates/:id', validateBody(dayTemplatePatchSchema), async (req, res) => {
    const patch = req.body as DayTemplatePatchInput;
    res.json(found(nameFree(await db.team.patchDayTemplate(param(req, 'id'), patch)), 'Template'));
  });

  /** Deletes it; days that pointed to it forget it (their tasks stay). */
  r.delete('/day-templates/:id', async (req, res) => {
    found(await db.team.removeDayTemplate(param(req, 'id')), 'Template');
    res.status(204).end();
  });

  /** Replaces the day's open tasks with the template's (pool, unassigned) → `{ tasks }`. */
  r.post('/days/:date/apply-template', validateBody(dayTemplateApplySchema), async (req, res) => {
    const { templateId } = req.body as DayTemplateApplyInput;
    const tasks = await db.team.applyDayTemplate(dateParam(req), templateId);
    res.json({ tasks: found(tasks, 'Template') });
  });

  /** One card's time: every copy in `ids` gets `minutes`, points scale with it. */
  r.patch('/days/:date/tasks/minutes', validateBody(dayTaskMinutesSchema), async (req, res) => {
    const { ids, minutes } = req.body as DayTaskMinutesInput;
    const tasks = await db.team.setDayTaskMinutes(dateParam(req), ids, minutes);
    if (!tasks) throw HttpError.notFound('Task not found');
    res.json(tasks);
  });

  /**
   * Assign, move to another member, unassign (memberId null) or reorder (index); or `{ roomId }`:
   * a cleaning task's room (null clears it; a room once per day; not while done).
   */
  r.patch('/days/:date/tasks/:id', validateBody(dayTaskPatchSchema), async (req, res) => {
    const date = dateParam(req);
    const body = req.body as DayTaskPatchInput;
    if ('roomId' in body) {
      const task = await db.team.setDayTaskRoom(date, param(req, 'id'), body.roomId);
      if (task === 'notCleaning') throw HttpError.badRequest('Only a cleaning task has a room');
      if (task === 'noRoom') throw HttpError.notFound('Room not found');
      if (task === 'duplicate') throw HttpError.conflict('This room is on another card that day');
      if (task === 'done') throw HttpError.conflict('The task is done');
      res.json(found(task, 'Task'));
      return;
    }
    const { memberId, index } = body as DayTaskMoveInput;
    if (memberId) await assertActiveMember(memberId);
    res.json(found(await db.team.moveDayTask(date, param(req, 'id'), memberId, index), 'Task'));
  });

  /** The admin may tick or untick any day. */
  r.put('/days/:date/tasks/:id/done', validateBody(doneSchema), async (req, res) => {
    const date = dateParam(req);
    const { done } = req.body as DoneInput;
    res.json(found(noRoom(await db.team.setDone(date, param(req, 'id'), done)), 'Task'));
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
