import { useEffect, useState } from 'react';

/**
 * Short enough to feel immediate, long enough that a fast refetch does not flash
 * a spinner.
 */
const APPEAR_DELAY_MS = 25;

type LoadingProps = {
    delay?: number; // ms
};

export function Loading({ delay = APPEAR_DELAY_MS }: LoadingProps) {
    const [isVisible, setIsVisible] = useState(delay <= 0);

    useEffect(() => {
        const timer = setTimeout(() => setIsVisible(true), delay);

        return () => clearTimeout(timer);
    }, [delay]);

    if (!isVisible) {
        return null;
    }

    return (
        <div
            className="flex items-center justify-center gap-1 py-16 h-full"
            role="status"
        >
            <span className="sr-only">Loading</span>
            {[0, 150, 300].map((delay) => (
                <span
                    key={delay}
                    aria-hidden
                    className="size-2 rounded-full bg-foreground motion-safe:animate-dot"
                    style={{ animationDelay: `${delay}ms` }}
                />
            ))}
        </div>
    );
}
