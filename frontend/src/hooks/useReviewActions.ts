import { api } from '../api/client';
import { Review } from '../api/types';
import useAction from './useAction';

/**
 * The three things an approver can do with a request. `onDone` runs as soon as the server agrees, before the request
 * disappears from the list of waiting ones. Undoing resolves once it is back in that list.
 */
const useReviewActions = () => {
    const { run, isBusy } = useAction();
    return {
        isBusy,
        approve: ({ id, version }: Review, note: string, onDone: () => void) =>
            run(() => api.put(`/requests/${id}/approve`, { version, note }).then(onDone)),
        decline: ({ id, version }: Review, reason: string, onDone?: () => void) =>
            run(() => api.put(`/requests/${id}/decline`, { version, reason }).then(onDone)),
        undo: ({ id }: Review) => run(() => api.put(`/requests/${id}/reopen`)),
    };
};

export default useReviewActions;
