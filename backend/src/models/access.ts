import { AccountRole, Prisma, RequestStatus } from '@prisma/client';
import db from '../common/db';
import { notify } from '../notifications';
import * as messages from '../notifications/messages';
import type { FullBooking } from './requestsModel';

/** The status of an approved booking, which depends on whether the author's TCard opens the room. */
export const getApprovedStatus = async (
  tx: Prisma.TransactionClient,
  room: { roomName: string; needTCardAccess: boolean },
  authorUtorid: string,
): Promise<RequestStatus> => {
  const canOpen =
    !room.needTCardAccess ||
    (await tx.room.count({
      where: { roomName: room.roomName, userAccess: { some: { utorid: authorUtorid } } },
    })) > 0;
  return canOpen ? RequestStatus.completed : RequestStatus.needTCard;
};

/** Asks the TCard office to add access, when an approved booking still needs it. */
export const askForAccess = async (booking: FullBooking) => {
  if (booking.status === RequestStatus.needTCard) {
    const office = await db.user.findMany({ where: { role: { in: [AccountRole.tcard, AccountRole.admin] } } });
    await notify('ROOM_ACCESS_REQUESTED', office, messages.accessRequested(booking.author.name, booking.room));
  }
};
