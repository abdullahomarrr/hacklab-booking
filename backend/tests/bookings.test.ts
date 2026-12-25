import { RequestStatus } from '@prisma/client';
import { beforeEach, describe, expect, it } from 'vitest';
import createApp from '../src/api';
import { sendReminders } from '../src/jobs/reminders';
import { as, at, booking, db, reset } from './helpers';

const statusOf = async (id: string) => (await db.request.findUniqueOrThrow({ where: { id } })).status;

const book = async (utorid: string, changes: object = {}): Promise<string> => {
  const response = await as(utorid).post('/requests', booking(changes));
  expect(response.body.message).toBeUndefined();
  return response.body.id;
};

const versionOf = async (id: string) => (await as('prof').get(`/requests/${id}/review`)).body.version;
const approve = async (id: string, app = createApp()) =>
  as('prof', app).put(`/requests/${id}/approve`, { version: await versionOf(id) });
const decline = async (id: string, reason: string) =>
  as('prof').put(`/requests/${id}/decline`, { version: await versionOf(id), reason });

beforeEach(() => reset());

describe('asking for a room', () => {
  it('creates a pending request that ends when it should', async () => {
    const { status, body } = await as('student1').post('/requests', booking());
    expect(status).toBe(200);
    expect(body).toMatchObject({ status: 'pending', startDate: at(2, 14), endDate: at(2, 16), canManage: true });
  });

  it.each([
    ['no title', { title: '   ' }],
    ['a title made of invisible characters', { title: '\u200B\u200B' }],
    ['half an emoji', { title: '\ud800' }],
    ['no description', { description: '' }],
    ['a title that is too long', { title: 'x'.repeat(61) }],
    ['the rules not accepted', { acceptsRules: false }],
    ['nobody coming', { people: 0 }],
    ['half a person', { people: 1.5 }],
    ['more people than seats', { people: 31 }],
    ['five hours', { hours: 5 }],
    ['zero hours', { hours: 0 }],
    ['a time in the past', { startDate: at(0, 0) }],
    ['half past the hour', { startDate: at(2, 14).replace(':00:00', ':30:00') }],
    ['before opening', { startDate: at(2, 7) }],
    ['running past closing', { startDate: at(2, 21), hours: 2 }],
    ['a year ahead', { startDate: at(260, 14) }],
    ['a date that is not a date', { startDate: 'tomorrow' }],
    ['a room id that is an object', { roomName: { contains: 'DH' } }],
  ])('refuses %s', async (_name, changes) => {
    const { status, body } = await as('student1').post('/requests', booking(changes));
    expect(status).toBe(400);
    expect(body.message).toBeTruthy();
    expect(await db.request.count()).toBe(0);
  });

  it('refuses weekends', async () => {
    const friday = new Date(at(5, 14)); // five weekdays on is always followed by a weekend within the week
    while (friday.getUTCDay() !== 6) {
      friday.setUTCDate(friday.getUTCDate() + 1);
    }
    const { body } = await as('student1').post('/requests', booking({ startDate: friday.toISOString() }));
    expect(body.message).toBe('The room is closed on weekends.');
  });

  it('allows back-to-back bookings but not overlapping ones', async () => {
    const id = await book('student1');
    await approve(id);
    await book('student2', { startDate: at(2, 16) });
    await book('student2', { startDate: at(2, 12) });
    const clash = await as('student2').post('/requests', booking({ startDate: at(2, 15), hours: 1 }));
    expect(clash.status).toBe(409);
  });

  it('refuses a room nobody approves for, and a room that does not exist', async () => {
    await db.room.create({ data: { roomName: 'EMPTY', friendlyName: 'Empty' } });
    expect((await as('student1').post('/requests', booking({ roomName: 'EMPTY' }))).status).toBe(409);
    expect((await as('student1').post('/requests', booking({ roomName: 'NOPE' }))).status).toBe(404);
  });

  it('stops one person from filling the calendar, even all at once', async () => {
    await reset({ requestLimit: 3 });
    const app = createApp();
    const responses = await Promise.all(
      [8, 10, 12, 14, 16, 18].map((hour) => as('student1', app).post('/requests', booking({ startDate: at(2, hour) }))),
    );
    expect(responses.filter((response) => response.status === 200)).toHaveLength(3);
    expect(responses.filter((response) => response.status === 429)).toHaveLength(3);
  });

  it('limits how many requests someone can send in an hour, without counting mistakes', async () => {
    await reset({ requestLimit: 100 });
    const app = createApp();
    const send = (changes: object) => as('student1', app).post('/requests', booking(changes));
    expect((await send({ title: '' })).status).toBe(400);
    const statuses = [];
    for (let i = 0; i < 16; i += 1) {
      statuses.push((await send({ startDate: at(2 + Math.floor(i / 7), 8 + (i % 7) * 2) })).status);
    }
    expect(statuses).toEqual([...Array(15).fill(200), 429]);
  });

  it('approves an approver’s own booking right away, unless others are waiting', async () => {
    expect(await statusOf(await book('prof', { startDate: at(3, 10) }))).toBe(RequestStatus.completed);
    await book('student1');
    expect(await statusOf(await book('prof'))).toBe(RequestStatus.pending);
  });
});

describe('changing and cancelling', () => {
  it('sends an approved booking back for review when it moves', async () => {
    const id = await book('student1');
    await approve(id);
    const { body } = await as('student1').put(`/requests/${id}`, booking({ startDate: at(2, 15) }));
    expect(body).toMatchObject({ status: 'pending', startDate: at(2, 15) });
  });

  it('lets only the author and group managers touch a booking', async () => {
    const id = await book('student1');
    expect((await as('student2').put(`/requests/${id}`, booking())).status).toBe(404);
    expect((await as('student2').delete(`/requests/${id}`)).status).toBe(404);
    expect((await as('student1').delete(`/requests/${id}`)).status).toBe(200);
    expect((await as('student1').delete(`/requests/${id}`)).status).toBe(409);
    expect((await as('student1').put(`/requests/${id}`, booking())).status).toBe(409);
  });
});

describe('reviewing', () => {
  it('gives a slot to exactly one of two people approved at the same moment', async () => {
    const ids = [await book('student1'), await book('student2')];
    const app = createApp();
    await Promise.all(ids.map((id) => approve(id, app)));
    const statuses = await Promise.all(ids.map(statusOf));
    expect(statuses.sort()).toEqual([RequestStatus.completed, RequestStatus.denied].sort());
  });

  it('declines clashing requests on approval, and brings them back on undo', async () => {
    const [winner, loser] = [await book('student1'), await book('student2', { startDate: at(2, 15) })];
    await approve(winner);
    expect(await statusOf(loser)).toBe(RequestStatus.denied);

    const list = await as('student2').get('/requests');
    expect(list.body[0].suggestion.startDate).toBe(at(2, 16));

    expect((await as('boss').put(`/requests/${winner}/reopen`)).status).toBe(409);
    expect((await as('prof').put(`/requests/${winner}/reopen`)).status).toBe(200);
    expect([await statusOf(winner), await statusOf(loser)]).toEqual(['pending', 'pending']);
  });

  it('does not offer a declined time again', async () => {
    const id = await book('student1');
    await decline(id, 'There is a class then');
    const [{ startDate, endDate, suggestion }] = (await as('student1').get('/requests')).body;
    expect(suggestion.startDate >= endDate || suggestion.endDate <= startDate).toBe(true);
  });

  it('needs a reason to decline', async () => {
    const id = await book('student1');
    expect((await decline(id, ' ')).status).toBe(400);
    expect((await decline(id, 'Exam week')).status).toBe(200);
    expect((await approve(id)).status).toBe(409);
  });

  it('refuses a decision on a version the approver has not seen', async () => {
    const id = await book('student1');
    const version = await versionOf(id);
    await as('student1').put(`/requests/${id}`, booking({ title: 'Giant party', people: 30 }));
    expect((await as('prof').put(`/requests/${id}/approve`, { version })).status).toBe(409);

    const latest = await versionOf(id);
    await book('student2');
    expect((await as('prof').put(`/requests/${id}/approve`, { version: latest })).status).toBe(409);
    expect((await approve(id)).status).toBe(200);
  });

  it('leaves a request declined on undo when its time has been given away since', async () => {
    const first = await book('student1');
    const displaced = await book('student2', { startDate: at(2, 15) });
    await approve(first);
    await approve(await book('student1', { startDate: at(2, 16), hours: 1 }));
    await as('prof').put(`/requests/${first}/reopen`);
    expect(await statusOf(first)).toBe(RequestStatus.pending);
    expect(await statusOf(displaced)).toBe(RequestStatus.denied);
  });

  it.each(['cancelled', 'moved'])('never approves a booking that is %s at the same moment', async (change) => {
    await db.room.create({
      data: { roomName: 'DH9999', friendlyName: 'Other', approvers: { connect: { utorid: 'boss' } } },
    });
    for (let round = 0; round < 5; round += 1) {
      const id = await book('student1', { startDate: at(3 + round, 14) });
      const version = await versionOf(id);
      const student = as('student1');
      const [answer, approval] = await Promise.all([
        change === 'cancelled'
          ? student.delete(`/requests/${id}`)
          : student.put(`/requests/${id}`, booking({ roomName: 'DH9999', startDate: at(3 + round, 14) })),
        as('prof').put(`/requests/${id}/approve`, { version }),
      ]);
      expect(answer.status).toBe(200);
      expect(approval.status).toBeLessThan(500);
      expect(await statusOf(id)).toBe(change === 'cancelled' ? RequestStatus.cancelled : RequestStatus.pending);
    }
  });

  it('keeps students, the TCard office and approvers of other rooms out', async () => {
    const id = await book('student1');
    await db.user.update({ where: { utorid: 'student2' }, data: { role: 'approver' } });
    expect((await as('student1').put(`/requests/${id}/approve`, { version: 'any' })).status).toBe(403);
    expect((await as('tcard').put(`/requests/${id}/approve`, { version: 'any' })).status).toBe(403);
    expect((await as('student2').put(`/requests/${id}/approve`, { version: 'any' })).status).toBe(404);
    expect((await as('student2').get('/requests/review')).body).toEqual([]);
    expect((await as('boss').get('/requests/review')).body).toHaveLength(1);
  });

  it('waits for TCard access when the room needs it', async () => {
    await reset({ needTCardAccess: true });
    const id = await book('student1');
    await approve(id);
    expect(await statusOf(id)).toBe(RequestStatus.needTCard);
    expect((await as('student1').put('/rooms/DH2014/access/student1')).status).toBe(403);

    const people = await as('tcard').get('/accounts/people');
    expect(people.body[0]).toMatchObject({ utorid: 'student1', waitingForAccess: ['DH2014'] });

    await as('tcard').put('/rooms/DH2014/access/student1');
    expect(await statusOf(id)).toBe(RequestStatus.completed);
    await as('tcard').delete('/rooms/DH2014/access/student1');
    expect(await statusOf(id)).toBe(RequestStatus.needTCard);
  });

  it('asks for TCard access when a room starts to need it', async () => {
    const id = await book('student1');
    await approve(id);
    await as('boss').put('/rooms/DH2014', { needTCardAccess: true });
    expect(await statusOf(id)).toBe(RequestStatus.needTCard);
    expect(await statusOf(await book('prof', { startDate: at(3, 14) }))).toBe(RequestStatus.needTCard);
  });
});

describe('what others can see', () => {
  it('hides who asked for a time until it is approved', async () => {
    const id = await book('student1');
    const path = `/rooms/DH2014/schedule?from=${at(1, 0)}&to=${at(4, 0)}`;
    expect((await as('student2').get(path)).body[0]).toMatchObject({ title: null, isApproved: false, isMine: false });
    expect((await as('student1').get(path)).body[0]).toMatchObject({ title: 'Study session', isMine: true });
    expect((await as('student2').get('/joan6/DH2014')).body.bookings).toEqual([]);

    await approve(id);
    const door = await as('student2').get('/joan6/DH2014');
    expect(door.body.bookings).toHaveLength(1);
    expect(JSON.stringify(door.body)).not.toContain('student1');
    expect((await as('student2').get('/joan6/DH2014.ical')).text).toContain('Study session');
    expect((await as('student2').get('/joan6/DH2014.ical')).text).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  });
});

describe('reminders', () => {
  it('sends one for each approved booking that is about to start', async () => {
    const soon = new Date(Date.now() + 30 * 60_000);
    const { id } = await db.request.create({
      data: {
        roomName: 'DH2014',
        authorUtorid: 'student1',
        title: 'Soon',
        description: '',
        status: 'completed',
        startDate: soon,
        endDate: new Date(soon.getTime() + 3_600_000),
      },
    });
    await sendReminders();
    expect((await db.request.findUniqueOrThrow({ where: { id } })).reminderSentAt).not.toBeNull();
  });
});
