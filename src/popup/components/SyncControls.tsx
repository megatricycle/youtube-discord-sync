import { FaTimes } from 'react-icons/fa';
import { Button } from './Button';

type SyncControlsProps = {
    onStop: () => void;
};

export function SyncControls({ onStop }: SyncControlsProps) {
    return (
        <div className="flex items-center w-full gap-4 shrink-0">
            <Button
                type="button"
                className="flex shrink-0 items-center gap-x-1 text-xs"
                onClick={onStop}
            >
                <FaTimes aria-hidden />
                <span>Stop syncing</span>
            </Button>
        </div>
    );
}
