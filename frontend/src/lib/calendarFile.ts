import { Booking } from '../api/types';

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
const stamp = (date: string | Date) => `${new Date(date).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;

/** Downloads a booking as an .ics file, which every calendar app can open. */
export const downloadCalendarFile = ({ id, title, startDate, endDate, room }: Booking) => {
    const place = [room.friendlyName, room.roomName, room.building].filter(Boolean).join(', ');
    const file = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Hacklab Booking//EN',
        'BEGIN:VEVENT',
        `UID:${id}@hacklabbooking.utm.utoronto.ca`,
        `DTSTAMP:${stamp(new Date())}`,
        `DTSTART:${stamp(startDate)}`,
        `DTEND:${stamp(endDate)}`,
        `SUMMARY:${escape(title)}`,
        `LOCATION:${escape(place)}`,
        'END:VEVENT',
        'END:VCALENDAR',
    ].join('\r\n');

    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' }));
    link.download = 'hacklab-booking.ics';
    link.click();
    URL.revokeObjectURL(link.href);
};
