import { User } from '@prisma/client';
import logger from '../common/logger';
import { sendEmail } from './email';
import { Channel, EventName, withDefaults } from './events';
import { Message } from './messages';
import { sendWebhook } from './webhooks';

const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => ESCAPES[character]);

export const toHtml = ({ lines, link }: Message): string =>
  [
    ...lines.map((line) => `<p>${escapeHtml(line).replace(/\n/g, '<br>')}</p>`),
    ...(link ? [`<p><a href="${FRONTEND_URL}${link.path}">${escapeHtml(link.label)}</a></p>`] : []),
    '<p>Hacklab Booking</p>',
  ].join('\n');

export const toText = ({ subject, lines, link }: Message): string =>
  [subject, ...lines, ...(link ? [`${link.label}: ${FRONTEND_URL}${link.path}`] : [])].join('\n');

export const emailMessage = (to: string, message: Message) =>
  sendEmail(to, message.subject, toHtml(message), toText(message));

const deliver = async (channel: Channel, user: User, message: Message) => {
  if (channel === 'email') {
    await emailMessage(user.email, message);
    return;
  }
  const url = channel === 'slack' ? user.slackWebhook : user.discordWebhook;
  if (url) {
    await sendWebhook(channel, url, toText(message));
  }
};

/** Tells each person about an event on the channels they chose. A failed delivery is logged, never thrown. */
export const notify = async (event: EventName, users: User[], message: Message) => {
  await Promise.all(
    users.flatMap((user) =>
      withDefaults(user.webhooks)[event].map((channel) =>
        deliver(channel, user, message).catch((error) =>
          logger.error(`Could not send ${event} to ${user.utorid} by ${channel}`, error),
        ),
      ),
    ),
  );
};
