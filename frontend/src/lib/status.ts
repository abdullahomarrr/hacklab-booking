import { Tone } from '../components/Label';
import { Booking, BookingStatus, GroupBooking } from '../api/types';
import { isPast } from './time';

export const isApproved = (status: BookingStatus): boolean => status === 'completed' || status === 'needTCard';
export const isOpen = (status: BookingStatus): boolean => status === 'pending' || isApproved(status);

/** Whether the time or details can still change. A declined booking can be sent again. */
export const canChange = ({ canManage, status, startDate }: Booking): boolean =>
    canManage && status !== 'cancelled' && !isPast(startDate);

/** How a booking's status reads in a label. */
export const describeStatus = ({ status, endDate }: Pick<GroupBooking, 'status' | 'endDate'>): [string, Tone] => {
    if (status === 'denied') {
        return ['Declined', 'red'];
    }
    if (status === 'cancelled') {
        return ['Cancelled', 'grey'];
    }
    if (isPast(endDate)) {
        return isApproved(status) ? ['Done', 'grey'] : ['Not answered', 'grey'];
    }
    return isApproved(status) ? ['Approved', 'green'] : ['Waiting for review', 'amber'];
};
