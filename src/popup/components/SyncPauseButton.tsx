import { FaPause, FaPlay } from 'react-icons/fa';
import { ClearButton } from './ClearButton';

type SyncPauseButtonProps = {
    isPaused: boolean;
    onToggle: () => void;
    className?: string;
};

export function SyncPauseButton({
    isPaused,
    onToggle,
    className,
}: SyncPauseButtonProps) {
    return (
        <ClearButton
            type="button"
            className={className}
            aria-label={isPaused ? 'Resume syncing' : 'Pause syncing'}
            onClick={onToggle}
        >
            {isPaused ? <FaPlay aria-hidden /> : <FaPause aria-hidden />}
        </ClearButton>
    );
}
