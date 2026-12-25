import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import createApp from '../src/api';
import { toHtml } from '../src/notifications';
import { isWebhookUrl } from '../src/notifications/webhooks';
import { as, db, reset } from './helpers';

beforeEach(() => reset());

describe('signing in', () => {
  it('needs a UofT identity', async () => {
    const app = createApp();
    expect((await request(app).get('/accounts')).status).toBe(401);
    const outsider = await request(app).get('/accounts').set({ utorid: 'someone', http_mail: 'a@gmail.com' });
    expect(outsider.status).toBe(401);
  });

  it('creates one account when a first visit sends many requests', async () => {
    const app = createApp();
    const responses = await Promise.all(Array.from({ length: 8 }, () => as('brandnew', app).get('/accounts')));
    expect(responses.map((response) => response.status)).toEqual(Array(8).fill(200));
    expect(responses[0].body).toMatchObject({ role: 'student', name: 'Name of brandnew' });
  });

  it('refuses changes that another website asks for', async () => {
    const response = await as('student1').put('/accounts', { name: 'Hacked' }).set('sec-fetch-site', 'cross-site');
    expect(response.status).toBe(403);
  });
});

describe('settings', () => {
  it('saves a new name and keeps it after signing in again', async () => {
    await as('student1').put('/accounts', { name: 'Jordan <b>Lee</b>', theme: 'dark' });
    const { body } = await as('student1').get('/accounts');
    expect(body).toMatchObject({ name: 'Jordan <b>Lee</b>', theme: 'dark' });
  });

  it('ignores fields that are not settings', async () => {
    await as('student1').put('/accounts', { role: 'admin', email: 'x@utoronto.ca' });
    expect((await as('student1').get('/accounts')).body.role).toBe('student');
  });

  it('only accepts real webhook URLs and never sends them back', async () => {
    const url = 'https://discord.com/api/webhooks/123/secret-token';
    expect((await as('student1').put('/accounts', { discordWebhook: 'http://localhost:5432/' })).status).toBe(400);
    expect((await as('student1').put('/accounts', { discordWebhook: url })).status).toBe(200);
    expect(JSON.stringify((await as('student1').get('/accounts')).body)).not.toContain('secret-token');
    expect((await as('student1').post('/accounts/webhooks/slack/test')).status).toBe(400);
  });

  it.each([
    'https://discord.com.evil.com/api/webhooks/1/a',
    'https://evil.com/https://discord.com/api/webhooks/1/a',
    'https://discord.com@evil.com/api/webhooks/1/a',
    'https://discord.com/api/webhooks/../../x',
  ])('refuses %s', (url) => expect(isWebhookUrl('discord', url)).toBe(false));

  it('escapes what people type before putting it in an email', () => {
    expect(toHtml({ subject: '', lines: ['<img src=x onerror=alert(1)>'] })).not.toContain('<img');
  });
});

describe('admin', () => {
  it('is only for admins', async () => {
    const room = { friendlyName: 'Mine' };
    for (const utorid of ['student1', 'prof', 'tcard']) {
      expect((await as(utorid).put('/accounts/student1/role', { role: 'admin' })).status).toBe(403);
      expect((await as(utorid).put('/rooms/DH2014', room)).status).toBe(403);
      expect((await as(utorid).get('/activity')).status).toBe(403);
    }
    expect((await as('student1').get('/accounts/people')).status).toBe(403);
  });

  it('changes roles, but never its own', async () => {
    expect((await as('boss').put('/accounts/student1/role', { role: 'approver' })).status).toBe(200);
    expect((await as('student1').get('/requests/review')).status).toBe(200);
    expect((await as('boss').put('/accounts/boss/role', { role: 'student' })).status).toBe(400);
    expect((await as('boss').put('/accounts/prof/role', { role: 'student' })).status).toBe(200);
    expect((await db.room.findFirst({ include: { approvers: true } }))?.approvers).toEqual([]);
  });

  it('always keeps an admin, even when two demote each other at once', async () => {
    await db.user.update({ where: { utorid: 'prof' }, data: { role: 'admin' } });
    await Promise.all([
      as('boss').put('/accounts/prof/role', { role: 'student' }),
      as('prof').put('/accounts/boss/role', { role: 'student' }),
    ]);
    expect(await db.user.count({ where: { role: 'admin' } })).toBe(1);
  });

  it('adds and edits rooms, with approvers who are allowed to approve', async () => {
    const room = {
      roomName: 'dh3000',
      friendlyName: 'New lab',
      building: 'Deerfield Hall',
      capacity: 12,
      requestLimit: 5,
      needTCardAccess: false,
      description: '',
      roomRules: '',
      approvers: ['prof'],
    };
    expect((await as('boss').post('/rooms', { ...room, approvers: ['student1'] })).status).toBe(400);
    expect((await as('boss').post('/rooms', room)).status).toBe(200);
    expect((await as('boss').post('/rooms', room)).status).toBe(409);
    expect((await as('boss').put('/rooms/DH3000', { approvers: [] })).status).toBe(200);
    const rooms = (await as('student1').get('/rooms')).body;
    expect(rooms.find((r: { roomName: string }) => r.roomName === 'DH3000').approvers).toEqual([]);
    expect((await as('boss').get('/activity')).body).toHaveLength(2);
  });
});

describe('bad input', () => {
  it.each([
    ['get', '/requests/not-a-uuid/review'],
    ['put', '/groups/not-a-uuid'],
    ['get', '/rooms/DH2014/schedule'],
    ['get', '/rooms/DH2014/schedule?from=x&to=y'],
  ] as const)('answers %s %s with a 400', async (method, path) => {
    expect((await as('boss')[method](path)).status).toBe(400);
  });

  it('answers broken JSON, bad URLs and unknown pages politely', async () => {
    const app = createApp();
    const headers = { utorid: 'student1', http_mail: 'student1@mail.utoronto.ca' };
    const broken = await request(app).put('/accounts').set(headers).type('json').send('{oops');
    expect(broken.status).toBe(400);
    expect((await request(app).get('/rooms/%E0%A4%A/schedule').set(headers)).status).toBe(400);
    expect((await as('student1').get('/nothing/here')).status).toBe(404);
    expect(
      (await as('student1').get('/rooms/%00/schedule?from=2027-01-01T00:00:00Z&to=2027-01-02T00:00:00Z')).status,
    ).toBeLessThan(500);
  });
});
