import { Review } from '../api/types';
import { plural, shortName } from './people';
import { isApproved } from './status';
import { endHourOf, formatHours, hourOf, slotHours } from './time';

export const describeHistory = ({ author }: Review): string => {
    const total = author.pastBookings + author.pastDeclined;
    if (total === 0) {
        return 'First booking';
    }
    const declined = author.pastDeclined === 0 ? 'none declined' : `${author.pastDeclined} declined`;
    return `${plural(author.pastBookings, 'past booking')} · ${declined}`;
};

/** The hours a request shares with another one. */
export const getOverlap = (a: Pick<Review, 'startDate' | 'endDate'>, b: typeof a): [from: number, to: number] => [
    Math.max(hourOf(a.startDate), hourOf(b.startDate)),
    Math.min(endHourOf(a), endHourOf(b)),
];

/** What approving a request does to the ones that clash with it. */
export const describeClashes = (review: Review): { title: string; text: string } | null => {
    const { clashes } = review;
    if (clashes.length === 0) {
        return null;
    }
    if (clashes.length === 1) {
        const [clash] = clashes;
        return {
            title: `Time conflict, ${formatHours(...getOverlap(review, clash))}`,
            text: `${clash.title} needs the room then too. If you approve this, we will decline ${clash.author} and suggest the nearest free time.`,
        };
    }
    const names = clashes.map((clash) => `${clash.title} (${clash.author}, ${formatHours(...slotHours(clash))})`);
    return {
        title: `${clashes.length} time conflicts`,
        text: `These need the room then too: ${names.join(', ')}. If you approve this, we will decline them and suggest the nearest free times.`,
    };
};

export const describeDecision = (review: Review): string => {
    const name = shortName(review.author.name);
    if (!isApproved(review.status)) {
        return `${name} has been told why, with a link to pick another time.`;
    }
    if (review.clashes.length === 0) {
        return `${name} has been told.`;
    }
    const others = review.clashes.map((clash) => shortName(clash.author)).join(', ');
    return `${name} has been told, and ${others} heard why theirs was declined.`;
};
