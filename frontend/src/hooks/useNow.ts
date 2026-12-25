import { useEffect, useState } from 'react';

/** The current time, updated every 30 seconds so "Now" markers and free times keep up. */
const useNow = (): Date => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(timer);
    }, []);
    return now;
};

export default useNow;
