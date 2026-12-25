/** The rules every booking has to follow, in one place. The frontend mirrors these in `src/lib/bookingRules.ts`. */
export const TIME_ZONE = 'America/Toronto';
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 22;
export const MAX_HOURS = 4;
export const MAX_DAYS_AHEAD = 120;

/** How long an approver can take back a decision. */
export const UNDO_MINUTES = 15;

export const REMINDER_MINUTES = 60;

export const TITLE_LENGTH = 60;
export const DESCRIPTION_LENGTH = 1000;
export const NOTE_LENGTH = 500;
export const NAME_LENGTH = 60;
export const GROUP_NAME_LENGTH = 40;
export const MAX_GROUP_INVITES = 50;
