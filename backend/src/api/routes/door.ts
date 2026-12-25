import { Router } from 'express';
import ical from 'ical-generator';
import roomsModel from '../../models/roomsModel';
import respond from '../respond';

const router = Router();

/** The calendar feed for a room, which anyone can subscribe to. */
router.get('/:room.ical', async (req, res, next) => {
  try {
    const room = await roomsModel.getPublicSchedule(req.params.room);
    const calendar = ical({ name: `${room.friendlyName} bookings` });
    room.bookings.forEach(({ id, start, end, title, bookedBy }) =>
      calendar.createEvent({ id, start, end, summary: title, description: bookedBy, location: room.roomName }),
    );
    res.type('text/calendar').send(calendar.toString());
  } catch (error) {
    next(error);
  }
});

router.get(
  '/:room',
  respond((req) => roomsModel.getPublicSchedule(req.params.room)),
);

export default router;
