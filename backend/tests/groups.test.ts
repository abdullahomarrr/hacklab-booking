import { beforeEach, describe, expect, it } from 'vitest';
import createApp from '../src/api';
import { as, booking, db, reset } from './helpers';

const createGroup = async (utorid = 'student1', name = 'DevCrew'): Promise<string> =>
  (await as(utorid).post('/groups', { name })).body.id;

const addMember = async (id: string, utorid: string) => {
  await as('student1').post(`/groups/${id}/invites`, { invitee: utorid });
  await as(utorid).post(`/groups/${id}/join`);
};

beforeEach(() => reset());

describe('groups', () => {
  it('makes whoever creates a group its manager', async () => {
    await createGroup();
    const { body } = await as('student1').get('/groups');
    expect(body[0]).toMatchObject({ name: 'DevCrew', role: 'manager', size: 1 });
  });

  it('refuses empty and taken names, whatever the capitals', async () => {
    await createGroup();
    expect((await as('student2').post('/groups', { name: ' ' })).status).toBe(400);
    expect((await as('student2').post('/groups', { name: 'devcrew' })).status).toBe(409);
    expect((await as('student2').post('/groups', { name: 'DevCre_' })).status).toBe(200);
  });

  it('lets people join by UTORid or email, before or after they first sign in', async () => {
    const id = await createGroup();
    await as('student1').post(`/groups/${id}/invites`, { invitee: 'STUDENT2' });
    await as('student1').post(`/groups/${id}/invites`, { invitee: 'newbie@mail.utoronto.ca' });
    for (const utorid of ['student2', 'newbie']) {
      expect((await as(utorid).get('/groups')).body[0].role).toBe('invited');
      expect((await as(utorid).post(`/groups/${id}/join`)).status).toBe(200);
      expect((await as(utorid).get('/groups')).body[0].role).toBe('member');
    }
  });

  it('refuses invites that make no sense', async () => {
    const id = await createGroup();
    const invite = (invitee: string) => as('student1').post(`/groups/${id}/invites`, { invitee });
    expect((await invite('someone@gmail.com')).status).toBe(400);
    expect((await invite('student1')).status).toBe(409);
    expect((await invite('student2')).status).toBe(200);
    expect((await invite('student2@mail.utoronto.ca')).status).toBe(409);
  });

  it('does not mistake one person for another in an invite', async () => {
    const { body } = await as('student1').post('/groups', { name: 'Typos' });
    const invited = await as('student1').post(`/groups/${body.id}/invites`, { invitee: 'student_@mail.utoronto.ca' });
    expect(invited.body.name).toBe('student_@mail.utoronto.ca');
  });

  it('does not let people in without an invite', async () => {
    const id = await createGroup();
    expect((await as('student2').post(`/groups/${id}/join`)).status).toBe(404);
    expect((await as('student2').put(`/groups/${id}`, { name: 'Mine' })).status).toBe(404);
    expect((await as('student2').post('/requests', booking({ groupId: id }))).status).toBe(403);
  });

  it('keeps management to managers', async () => {
    const id = await createGroup();
    await addMember(id, 'student2');
    expect((await as('student2').put(`/groups/${id}`, { name: 'Mine' })).status).toBe(403);
    expect((await as('student2').delete(`/groups/${id}`)).status).toBe(403);
    expect((await as('student2').delete(`/groups/${id}/members/student1`)).status).toBe(403);
    expect((await as('student2').delete(`/groups/${id}/members/student2`)).status).toBe(200);
  });

  it('always keeps one manager, even when two leave at once', async () => {
    const id = await createGroup();
    expect((await as('student1').delete(`/groups/${id}/members/student1`)).status).toBe(409);
    await addMember(id, 'student2');
    await as('student1').put(`/groups/${id}/members/student2`, { role: 'manager' });
    const app = createApp();
    await Promise.all(['student1', 'student2'].map((me) => as(me, app).delete(`/groups/${id}/members/${me}`)));
    expect(await db.groupMember.count({ where: { groupId: id, role: 'manager' } })).toBe(1);
  });

  it('cancels upcoming bookings when a group is deleted, but keeps the records', async () => {
    const id = await createGroup();
    await as('student1').post('/requests', booking({ groupId: id }));
    expect((await as('student1').delete(`/groups/${id}`)).status).toBe(200);
    expect(await db.request.findFirst()).toMatchObject({ status: 'cancelled', groupId: null });
  });

  it('lets managers cancel a member’s booking, but not other members', async () => {
    const id = await createGroup();
    await addMember(id, 'student2');
    const { body } = await as('student2').post('/requests', booking({ groupId: id }));
    await addMember(id, 'student3');
    expect((await as('student3').delete(`/requests/${body.id}`)).status).toBe(404);
    expect((await as('student1').delete(`/requests/${body.id}`)).status).toBe(200);
  });
});
