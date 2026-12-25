import useSWR, { mutate, SWRConfiguration } from 'swr';
import { api, ApiError } from './client';
import { ActivityEntry, AdminPerson, Booking, Group, Profile, Review, Room, ScheduleItem } from './types';

const LIVE: SWRConfiguration = { refreshInterval: 30_000 };

const useQuery = <T>(path: string | null, options?: SWRConfiguration) =>
    useSWR<T, ApiError>(path, (key: string) => api.get<T>(key), {
        // Asking again only helps when the server was unreachable or broken, not when it said no.
        shouldRetryOnError: (error: ApiError) => error.status === 0 || error.status >= 500,
        ...options,
    });

export const useProfile = () => useQuery<Profile>('/accounts', { refreshInterval: 60_000 });
export const useRooms = () => useQuery<Room[]>('/rooms');
export const useBookings = () => useQuery<Booking[]>('/requests', LIVE);
export const useGroups = () => useQuery<Group[]>('/groups');
export const useReviews = () => useQuery<Review[]>('/requests/review', LIVE);
export const useReview = (id: string) => useQuery<Review>(`/requests/${encodeURIComponent(id)}/review`, LIVE);
export const useActivity = (isAllowed: boolean) => useQuery<ActivityEntry[]>(isAllowed ? '/activity' : null);
export const usePeople = (search: string) =>
    useQuery<AdminPerson[]>(`/accounts/people?search=${encodeURIComponent(search)}`, { keepPreviousData: true });

export const useSchedule = (roomName: string | undefined, from: Date, to: Date) =>
    useQuery<ScheduleItem[]>(
        roomName
            ? `/rooms/${encodeURIComponent(roomName)}/schedule?from=${from.toISOString()}&to=${to.toISOString()}`
            : null,
        LIVE,
    );

/** Fetches everything on screen again, after a change that several parts of the page may show. */
export const refresh = () => mutate(() => true);
