import { useEffect, useState } from 'react';

/** Follows `value`, but only once it has stopped changing for a moment. */
const useDebounced = <T>(value: T, delay = 250): T => {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);
    return settled;
};

export default useDebounced;
