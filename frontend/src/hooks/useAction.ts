import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { refresh } from '../api/queries';
import { useToast } from '../components/Toast';

/**
 * Runs a change on the server: ignores a second click while the first is on its way, shows the reason if it fails,
 * and fetches the page's data again. Resolves to whether it worked, once everything on screen is up to date.
 */
const useAction = () => {
    const toast = useToast();
    const isRunning = useRef(false);
    const [isBusy, setIsBusy] = useState(false);

    const run = useCallback(
        async (change: () => Promise<unknown>, doneMessage?: string): Promise<boolean> => {
            if (isRunning.current) {
                return false;
            }
            isRunning.current = true;
            setIsBusy(true);
            try {
                await change();
                if (doneMessage) {
                    toast.success(doneMessage);
                }
                return true;
            } catch (error) {
                toast.error(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
                return false;
            } finally {
                await refresh();
                isRunning.current = false;
                setIsBusy(false);
            }
        },
        [toast],
    );

    return { run, isBusy };
};

export default useAction;
