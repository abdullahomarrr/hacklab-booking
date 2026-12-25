import dayjs from 'dayjs';
import db from '../common/db';
import logger from '../common/logger';
import { REMINDER_MINUTES } from '../config/bookingRules';
import { bookingInclude } from '../models/requestsModel';
import { APPROVED } from '../models/slots';
import { notify } from '../notifications';
import { reminder } from '../notifications/messages';

/** Reminds everyone whose booking starts within the hour, once each. */
export const sendReminders = async () => {
  const due = await db.request.findMany({
    where: {
      status: { in: APPROVED },
      reminderSentAt: null,
      startDate: { gt: new Date(), lte: dayjs().add(REMINDER_MINUTES, 'minute').toDate() },
    },
    include: bookingInclude,
  });
  for (const booking of due) {
    // Marking it first means a crash or a second server can never send the same reminder twice.
    const { count } = await db.request.updateMany({
      where: { id: booking.id, reminderSentAt: null },
      data: { reminderSentAt: new Date() },
    });
    if (count > 0) {
      const people = booking.group?.members.map((member) => member.user) ?? [booking.author];
      await notify('BOOKING_REMINDER', people, reminder(booking));
    }
  }
};

const startReminders = () => {
  const run = () => sendReminders().catch((error) => logger.error('Could not send reminders', error));
  setInterval(run, 60_000);
  void run();
};

export default startReminders;
