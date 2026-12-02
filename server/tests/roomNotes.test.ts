import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, formatDate, todayLocal } from '@app/shared';
import { setup, HOUSEKEEPER_PIN, RECEPTION_PIN, type TestEnv } from './helpers';

describe('room notes API', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const day = (n: number) => formatDate(addDays(todayLocal(), n));
  const data = async () => (await env.api().get('/api/data').expect(200)).body;
  const newRoom = async () =>
    (await env.api().post('/api/rooms').send({ number: '101' }).expect(201)).body as { id: string };

  it('a note is saved with its cleaning, dated that day, newest first', async () => {
    const room = await newRoom();
    const h = await env.login(HOUSEKEEPER_PIN);
    const clean = (date: string, note?: string) =>
      h.post(`/api/rooms/${room.id}/cleanings`).send({ date, by: 'Mari', note }).expect(201);

    const first = (await clean(day(-5), '  Stain on the carpet  ')).body;
    expect(first.notes).toEqual([
      { id: expect.any(String), date: day(-5), by: 'Mari', text: 'Stain on the carpet' },
    ]);
    // no note, or a blank one: only the cleaning
    await clean(day(-3));
    await clean(day(-2), '   ');
    const last = (await clean(day(0), 'Lamp broken')).body;
    expect(last.cleanings).toHaveLength(4);
    expect(last.notes.map((n: { text: string }) => n.text)).toEqual([
      'Lamp broken',
      'Stain on the carpet',
    ]);
    expect((await data()).roomNotes[room.id]).toEqual(last.notes);
  });

  it('a note can be added without a cleaning, dated today', async () => {
    const room = await newRoom();
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: day(-2), by: 'Mari', note: 'Older' })
      .expect(201);
    const h = await env.login(HOUSEKEEPER_PIN);
    const notes = (
      await h.post(`/api/rooms/${room.id}/notes`).send({ by: ' Kati ', text: ' Lamp ' }).expect(201)
    ).body;
    expect(notes).toEqual([
      { id: expect.any(String), date: day(0), by: 'Kati', text: 'Lamp' },
      { id: expect.any(String), date: day(-2), by: 'Mari', text: 'Older' },
    ]);
    const after = await data();
    expect(after.roomNotes[room.id]).toEqual(notes);
    // only the one cleaning
    expect(after.cleanings[room.id]).toHaveLength(1);

    await h.post(`/api/rooms/${room.id}/notes`).send({ by: 'Kati', text: '  ' }).expect(400);
    await h.post(`/api/rooms/${room.id}/notes`).send({ by: '', text: 'x' }).expect(400);
    await h
      .post(`/api/rooms/${room.id}/notes`)
      .send({ by: 'Kati', text: 'x'.repeat(501) })
      .expect(400);
    await h.post('/api/rooms/nope/notes').send({ by: 'Kati', text: 'x' }).expect(404);
    // needs the cleaning permission
    const r = await env.login(RECEPTION_PIN);
    await r.post(`/api/rooms/${room.id}/notes`).send({ by: 'Liis', text: 'x' }).expect(403);
  });

  it('refuses a note that is too long', async () => {
    const room = await newRoom();
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: day(0), by: 'Mari', note: 'x'.repeat(501) })
      .expect(400);
    expect((await data()).cleanings).toEqual({});
  });

  it('the admin edits and deletes a note; the housekeeper may not', async () => {
    const room = await newRoom();
    const { notes } = (
      await env
        .api()
        .post(`/api/rooms/${room.id}/cleanings`)
        .send({ date: day(0), by: 'Mari', note: 'Lamp' })
        .expect(201)
    ).body;
    const id = notes[0].id;
    const h = await env.login(HOUSEKEEPER_PIN);
    await h.patch(`/api/room-notes/${id}`).send({ text: 'x' }).expect(403);
    await h.delete(`/api/room-notes/${id}`).expect(403);

    const edited = (
      await env.api().patch(`/api/room-notes/${id}`).send({ text: ' Lamp fixed ' }).expect(200)
    ).body;
    expect(edited).toEqual({ id, date: day(0), by: 'Mari', text: 'Lamp fixed' });
    await env.api().patch(`/api/room-notes/${id}`).send({ text: '  ' }).expect(400);
    await env.api().patch('/api/room-notes/nope').send({ text: 'x' }).expect(404);

    await env.api().delete(`/api/room-notes/${id}`).expect(204);
    await env.api().delete(`/api/room-notes/${id}`).expect(404);
    expect((await data()).roomNotes).toEqual({});
  });

  it('notes are kept forever, go with backups and go away with their room', async () => {
    const room = await newRoom();
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: day(-400), by: 'Mari', note: 'Very old' })
      .expect(201);
    // A later change runs the pruning: old cleanings go (except the latest), the note stays
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: day(0), by: 'A' });
    const backup = await data();
    expect(backup.roomNotes[room.id]).toHaveLength(1);

    await env.api().post('/api/restore').send(backup).expect(200);
    expect((await data()).roomNotes).toEqual(backup.roomNotes);

    await env.api().delete(`/api/rooms/${room.id}`).expect(204);
    expect((await data()).roomNotes).toEqual({});
  });
});
