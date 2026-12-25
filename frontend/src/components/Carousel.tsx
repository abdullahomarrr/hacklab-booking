import { CSSProperties, Key, ReactNode, useState } from 'react';
import classNames from '../lib/classNames';
import styles from './Carousel.module.css';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

interface CarouselProps<T> {
    label: string;
    role?: 'list' | 'radiogroup';
    items: T[];
    getKey: (item: T) => Key;
    index: number; // the chosen item
    onChoose: (index: number) => void;
    visible: number; // how many fit side by side
    gap: number;
    children: (item: T, index: number) => ReactNode;
}

/** A row that slides only as far as needed to keep the chosen item in view, with arrows to choose the next one. */
const Carousel = <T,>({
    label,
    role = 'list',
    items,
    getKey,
    index,
    onChoose,
    visible,
    gap,
    children,
}: CarouselProps<T>) => {
    const [start, setStart] = useState(0);
    const last = Math.max(0, items.length - visible);
    const inView = Math.min(last, Math.max(index - visible + 1, Math.min(index, start)));
    if (inView !== start) {
        setStart(inView);
    }

    return (
        <div className={styles.carousel}>
            <div className={styles.view}>
                <div
                    role={role}
                    aria-label={label}
                    className={styles.track}
                    style={{ '--start': inView, '--visible': visible, '--gap': `${gap}px` } as CSSProperties}
                >
                    {items.map((item, at) => (
                        <div key={getKey(item)} className={styles.item} role={role === 'list' ? 'listitem' : undefined}>
                            {children(item, at)}
                        </div>
                    ))}
                </div>
            </div>
            {items.length > 1 && (
                <>
                    <button
                        type="button"
                        className={classNames(styles.arrow, styles.previous)}
                        aria-label="Previous group"
                        disabled={index <= 0}
                        onClick={() => onChoose(index - 1)}
                    >
                        <ChevronLeftIcon size={16} />
                    </button>
                    <button
                        type="button"
                        className={classNames(styles.arrow, styles.next)}
                        aria-label="Next group"
                        disabled={index >= items.length - 1}
                        onClick={() => onChoose(index + 1)}
                    >
                        <ChevronRightIcon size={16} />
                    </button>
                </>
            )}
        </div>
    );
};

export default Carousel;
