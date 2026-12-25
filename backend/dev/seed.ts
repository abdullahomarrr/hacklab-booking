import { AccountRole, GroupRole, RequestStatus } from '@prisma/client';
import { Dayjs } from 'dayjs';
import db from '../src/common/db';
import { atHour, inToronto, isWeekend } from '../src/common/time';

const { pending, completed, denied } = RequestStatus;

const PEOPLE: [utorid: string, name: string, role?: AccountRole][] = [
  ['leejor12', 'Jordan Lee'],
  ['rodrig42', 'Maya Rodriguez'],
  ['ahmedn7', 'Noah Ahmed'],
  ['shahpri1', 'Priya Shah'],
  ['okafors3', 'Sam Okafor'],
  ['okaford8', 'Daniel Okafor'],
  ['tranleo5', 'Leo Tran'],
  ['moral119', 'Ana Morales'],
  ['chensa24', 'Sara Chen'],
  ['patelam', 'Dr. Amira Patel', AccountRole.approver],
  ['chenmich', 'Dr. Michael Chen', AccountRole.admin],
  ['tcardutm', 'TCard Office', AccountRole.tcard],
];

/** Each group's manager comes first. */
const GROUPS: Record<string, string[]> = {
  DevCrew: ['leejor12', 'rodrig42', 'ahmedn7'],
  'CSSC Events': ['shahpri1', 'leejor12', 'okaford8', 'chensa24', 'moral119', 'tranleo5'],
  'Design Club': ['shahpri1', 'tranleo5', 'moral119'],
  'Robotics Club': ['okafors3', 'leejor12', 'tranleo5', 'chensa24'],
  'Game Dev Circle': ['moral119', 'leejor12', 'chensa24'],
};

interface SampleBooking {
  day: number; // weekdays from today
  hour: number;
  hours: number;
  title: string;
  author: string;
  group?: string;
  status: RequestStatus;
  people?: number;
  reason?: string;
}

const BOOKINGS: SampleBooking[] = [
  { day: -12, hour: 15, hours: 2, title: 'Project kickoff', author: 'ahmedn7', group: 'DevCrew', status: completed },
  {
    day: -9,
    hour: 18,
    hours: 3,
    title: 'Playtest night',
    author: 'moral119',
    group: 'Game Dev Circle',
    status: completed,
  },
  {
    day: -7,
    hour: 18,
    hours: 2,
    title: 'Demo rehearsal',
    author: 'leejor12',
    group: 'DevCrew',
    status: denied,
    reason: 'The room is being cleaned that evening.',
  },
  {
    day: -5,
    hour: 17,
    hours: 2,
    title: 'Resume workshop',
    author: 'okaford8',
    group: 'CSSC Events',
    status: completed,
  },
  { day: -3, hour: 14, hours: 2, title: 'Sprint planning', author: 'rodrig42', group: 'DevCrew', status: completed },
  { day: -2, hour: 18, hours: 4, title: 'Games night', author: 'shahpri1', group: 'CSSC Events', status: completed },
  { day: 1, hour: 10, hours: 2, title: 'CSC263 midterm study', author: 'leejor12', status: completed, people: 6 },
  {
    day: 1,
    hour: 18,
    hours: 2,
    title: 'Figma basics',
    author: 'shahpri1',
    group: 'Design Club',
    status: completed,
    people: 14,
  },
  {
    day: 2,
    hour: 16,
    hours: 2,
    title: 'Hackathon team kickoff',
    author: 'leejor12',
    group: 'DevCrew',
    status: pending,
    people: 8,
  },
  { day: 2, hour: 17, hours: 2, title: 'Networks study group', author: 'chensa24', status: pending, people: 5 },
  {
    day: 3,
    hour: 18,
    hours: 2,
    title: 'Portfolio review night',
    author: 'tranleo5',
    group: 'Design Club',
    status: completed,
    people: 12,
  },
  {
    day: 3,
    hour: 13,
    hours: 3,
    title: 'Robotics weekly build',
    author: 'okafors3',
    group: 'Robotics Club',
    status: pending,
    people: 10,
  },
  { day: 4, hour: 9, hours: 1, title: 'TA office hours', author: 'okaford8', status: pending, people: 4 },
  {
    day: 5,
    hour: 13,
    hours: 2,
    title: 'Robot demo prep',
    author: 'leejor12',
    group: 'DevCrew',
    status: denied,
    reason: 'The Hacklab hosts a class at that time.',
  },
  {
    day: 6,
    hour: 12,
    hours: 3,
    title: 'Winter workshop',
    author: 'shahpri1',
    group: 'CSSC Events',
    status: completed,
    people: 25,
  },
];

const DETAILS: Record<string, string> = {
  'Hackathon team kickoff': 'Planning our project for the winter hackathon. We need the projector and the whiteboards.',
  'Networks study group': 'Going over CSC358 problem sets before the exam.',
  'Robotics weekly build': 'Weekly build night. We bring our own tools and tidy up after.',
};

const addWeekdays = (from: Dayjs, count: number): Dayjs => {
  const step = Math.sign(count);
  let day = from;
  for (let left = Math.abs(count); left > 0;) {
    day = day.add(step, 'day');
    if (!isWeekend(day)) {
      left -= 1;
    }
  }
  return day;
};

const createRooms = async () => {
  const connect = (...utorids: string[]) => ({ connect: utorids.map((utorid) => ({ utorid })) });
  await db.room.create({
    data: {
      roomName: 'DH2014',
      friendlyName: 'Hacklab',
      building: 'Deerfield Hall',
      capacity: 30,
      needTCardAccess: true,
      description: 'Projector, whiteboards and movable tables.',
      roomRules: [
        'Leave the room the way you found it.',
        'No food near the equipment. Drinks need a lid.',
        'Whoever books stays until everyone has left.',
      ].join('\n'),
      approvers: connect('patelam', 'chenmich'),
      userAccess: connect('leejor12', 'shahpri1', 'tranleo5', 'moral119'),
    },
  });
  await db.room.create({
    data: {
      roomName: 'DH2020',
      friendlyName: 'Innovation Lab',
      building: 'Deerfield Hall',
      capacity: 16,
      description: 'Two large screens and round tables.',
      roomRules: 'Leave the room the way you found it.\nKeep the door closed after 6 PM.',
      approvers: connect('chenmich'),
    },
  });
  await db.room.create({
    data: {
      roomName: 'DH3050',
      friendlyName: 'Study Room B',
      building: 'Deerfield Hall',
      capacity: 8,
      description: 'A quiet room with one long table.',
    },
  });
};

/** Fills an empty database with people, rooms, groups and bookings around today. */
const seed = async () => {
  if ((await db.room.count()) > 0) {
    return;
  }
  await db.user.createMany({
    data: PEOPLE.map(([utorid, name, role = AccountRole.student]) => ({
      utorid,
      name,
      role,
      email: `${name.replace('Dr. ', '').replace(' ', '.').toLowerCase()}@${role === AccountRole.student ? 'mail.' : ''}utoronto.ca`,
      webhooks: {},
    })),
  });
  await createRooms();

  const today = inToronto();
  const groupIds: Record<string, string> = {};
  for (const [name, utorids] of Object.entries(GROUPS)) {
    const joinedAt = today.subtract(80, 'day').toDate();
    const group = await db.group.create({
      data: {
        name,
        createdAt: joinedAt,
        members: {
          create: utorids.map((utorid, index) => ({
            utorid,
            role: index === 0 ? GroupRole.manager : GroupRole.member,
            joinedAt,
          })),
        },
      },
    });
    groupIds[name] = group.id;
  }
  await db.groupInvite.createMany({
    data: [
      { groupId: groupIds['Design Club'], invitee: 'leejor12', invitedByUtorid: 'shahpri1' },
      { groupId: groupIds.DevCrew, invitee: 'alex.kim@mail.utoronto.ca', invitedByUtorid: 'leejor12' },
    ],
  });

  await db.request.createMany({
    data: BOOKINGS.map(({ day, hour, hours, title, author, group, status, people = 5, reason }) => {
      const date = addWeekdays(today, day);
      return {
        title,
        status,
        people,
        reason,
        description: DETAILS[title] ?? `${title}, booked for ${people} people.`,
        startDate: atHour(date, hour),
        endDate: atHour(date, hour + hours),
        roomName: 'DH2014',
        authorUtorid: author,
        groupId: group && groupIds[group],
        decidedByUtorid: status === pending ? null : 'patelam',
        decidedAt: status === pending ? null : today.subtract(1, 'day').toDate(),
      };
    }),
  });
  await db.activity.createMany({
    data: [
      {
        actorName: 'Dr. Michael Chen',
        summary: 'added Study Room B (DH3050)',
        createdAt: today.subtract(6, 'day').toDate(),
      },
      {
        actorName: 'TCard Office',
        summary: 'gave Jordan Lee access to DH2014',
        createdAt: today.subtract(4, 'day').toDate(),
      },
      {
        actorName: 'Dr. Amira Patel',
        summary: 'approved “CSC263 midterm study” for Jordan Lee',
        createdAt: today.subtract(1, 'day').toDate(),
      },
    ],
  });
};

export default seed;
