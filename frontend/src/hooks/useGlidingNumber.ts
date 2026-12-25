import { useEffect, useRef, useState } from 'react';

const DURATION = 420;

/** Counts up or down to `target` whenever it changes, or jumps straight there when `isGliding` is false. */
const useGlidingNumber = (target: number, isGliding = true): number => {
    const [shown, setShown] = useState(target);
    const current = useRef(target);

    useEffect(() => {
        const from = current.current;
        const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let frame = 0;
        let start: number | undefined;

        const show = (value: number) => {
            current.current = value;
            setShown(value);
        };
        const step = (time: number) => {
            start ??= time;
            const progress = Math.min(1, (time - start) / DURATION);
            show(Math.round(from + (target - from) * (1 - (1 - progress) ** 3)));
            if (progress < 1) {
                frame = requestAnimationFrame(step);
            }
        };

        if (from === target || !isGliding || isStill || document.hidden) {
            show(target);
        } else {
            frame = requestAnimationFrame(step);
        }
        return () => cancelAnimationFrame(frame);
    }, [target, isGliding]);

    return isGliding ? shown : target;
};

export default useGlidingNumber;
