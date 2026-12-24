import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatDate,
  todayLocal,
  type Guide,
  type GuideTopic,
  type MyDayTask,
  type TaskTemplate,
  type TeamMember,
} from '@app/shared';
import { HOUSEKEEPER_PIN, setup, type TestEnv } from './helpers';

interface MeDay {
  member: { id: string; name: string };
  tasks: MyDayTask[];
}

describe('Guide task links and read marks', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const createTopic = async (title = 'Beds', text = ''): Promise<GuideTopic> => {
    const guide = (await env.api().post('/api/guides').send({ title: 'Cleaning' }).expect(201))
      .body as Guide;
    return (
      await env.api().post(`/api/guides/${guide.id}/topics`).send({ title, text }).expect(201)
    ).body as GuideTopic;
  };
  const addMember = async (name: string, pin: string): Promise<TeamMember> =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const addTemplate = async (guideTopicId?: string): Promise<TaskTemplate> =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({
          title: 'Beds',
          minutes: 10,
          points: 10,
          ...(guideTopicId && { guideTopicId }),
        })
        .expect(201)
    ).body as TaskTemplate;
  const plan = async (templateId: string, memberId: string) =>
    (
      await env
        .api()
        .post(`/api/team/days/${today}/tasks`)
        .send({ templateId, memberId })
        .expect(201)
    ).body as MyDayTask;
  const me = async (pin: string) =>
    (await (await env.login(pin)).get('/api/me/day').expect(200)).body as MeDay;

  it('sets, clears and validates the template link', async () => {
    const topic = await createTopic();

    await env
      .api()
      .post('/api/team/templates')
      .send({ title: 'Bad', minutes: 5, points: 5, guideTopicId: 'nope' })
      .expect(404);

    const tpl = await addTemplate(topic.id);
    expect(tpl.guideTopicId).toBe(topic.id);

    const cleared = (
      await env
        .api()
        .patch(`/api/team/templates/${tpl.id}`)
        .send({ guideTopicId: null })
        .expect(200)
    ).body as TaskTemplate;
    expect(cleared.guideTopicId).toBeUndefined();

    const set = (
      await env
        .api()
        .patch(`/api/team/templates/${tpl.id}`)
        .send({ guideTopicId: topic.id })
        .expect(200)
    ).body as TaskTemplate;
    expect(set.guideTopicId).toBe(topic.id);

    await env
      .api()
      .patch(`/api/team/templates/${tpl.id}`)
      .send({ guideTopicId: 'nope' })
      .expect(404);
  });

  it('marks a task guide unread → read → updated → read; a minor fix keeps it read', async () => {
    const topic = await createTopic('Beds', 'Fold the towels');
    const tpl = await addTemplate(topic.id);
    const mari = await addMember('Mari', '4321');
    await plan(tpl.id, mari.id);
    const agent = await env.login('4321');

    const day = async () => (await agent.get('/api/me/day').expect(200)).body as MeDay;
    const mark = async () => (await day()).tasks[0]!.guide;

    expect(await mark()).toEqual({ topicId: topic.id, mark: 'unread' });

    const read = (await agent.put(`/api/me/guide-reads/${topic.id}`).expect(200)).body as {
      topicId: string;
      readAt: string;
    };
    expect(read).toEqual({ topicId: topic.id, readAt: expect.any(String) });
    await agent
      .get('/api/me/guide-reads')
      .expect(200)
      .expect({ [topic.id]: read.readAt });
    expect(await mark()).toEqual({ topicId: topic.id, mark: 'read' });

    await new Promise((resolve) => setTimeout(resolve, 10));
    await env.api().patch(`/api/guide-topics/${topic.id}`).send({ text: 'Changed' }).expect(200);
    expect(await mark()).toEqual({ topicId: topic.id, mark: 'updated' });

    const again = (await agent.put(`/api/me/guide-reads/${topic.id}`).expect(200)).body as {
      readAt: string;
    };
    expect(await mark()).toEqual({ topicId: topic.id, mark: 'read' });

    await new Promise((resolve) => setTimeout(resolve, 10));
    await env
      .api()
      .patch(`/api/guide-topics/${topic.id}`)
      .send({ text: 'Small fix', minor: true })
      .expect(200);
    expect(await mark()).toEqual({ topicId: topic.id, mark: 'read' });
    await agent
      .get('/api/me/guide-reads')
      .expect(200)
      .expect({ [topic.id]: again.readAt });

    const done = (
      await agent
        .put(`/api/me/tasks/${(await day()).tasks[0]!.id}/done`)
        .send({ done: true })
        .expect(200)
    ).body as MeDay;
    expect(done.tasks[0]!.guide).toEqual({ topicId: topic.id, mark: 'read' });
  });

  it("keeps another member's reads separate and shows no guide once the topic is removed", async () => {
    const topic = await createTopic();
    const tpl = await addTemplate(topic.id);
    const mari = await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    await plan(tpl.id, mari.id);
    await plan(tpl.id, anna.id);

    const mariAgent = await env.login('4321');
    await mariAgent.put(`/api/me/guide-reads/${topic.id}`).expect(200);
    expect((await me('4321')).tasks[0]!.guide).toEqual({ topicId: topic.id, mark: 'read' });
    expect((await me('5678')).tasks[0]!.guide).toEqual({ topicId: topic.id, mark: 'unread' });

    await env.api().delete(`/api/guide-topics/${topic.id}`).expect(204);
    expect('guide' in (await me('4321')).tasks[0]!).toBe(false);
    expect('guide' in (await me('5678')).tasks[0]!).toBe(false);
    await mariAgent.get('/api/me/guide-reads').expect(200).expect({});
  });

  it('needs a member session with the guides permission; unknown topic → 404', async () => {
    const topic = await createTopic();
    await env.request().get('/api/me/guide-reads').expect(401);
    for (const agent of [env.api(), await env.login(HOUSEKEEPER_PIN)]) {
      await agent.put(`/api/me/guide-reads/${topic.id}`).expect(403);
      await agent.get('/api/me/guide-reads').expect(403);
    }

    const mari = await addMember('Mari', '4321');
    expect(mari.id).toBeTruthy();
    const agent = await env.login('4321');
    await agent.put('/api/me/guide-reads/nope').expect(404);
    await agent.get('/api/me/guide-reads').expect(200).expect({});

    await env
      .api()
      .patch('/api/settings')
      .send({ rolePermissions: { housekeeper: ['count'], reception: ['checklist'] } })
      .expect(200);
    await agent.put(`/api/me/guide-reads/${topic.id}`).expect(403);
    await agent.get('/api/me/guide-reads').expect(403);
  });
});
