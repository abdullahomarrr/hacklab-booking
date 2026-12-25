/** The same rules as `backend/src/config/bookingRules.ts`, which has the final say. */
export const TIME_ZONE = 'America/Toronto';
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 22;
export const MAX_HOURS = 4;
export const MAX_DAYS_AHEAD = 120;
export const DEFAULT_HOURS = 2;

export const TITLE_LENGTH = 60;
export const DESCRIPTION_LENGTH = 1000;
export const NOTE_LENGTH = 500;
export const NAME_LENGTH = 60;
export const GROUP_NAME_LENGTH = 40;

/** How many people a room without a set number of seats is assumed to hold. */
export const FALLBACK_CAPACITY = 30;

export const OPEN_HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, index) => OPEN_HOUR + index);
