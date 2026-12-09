import { FaTimes } from 'react-icons/fa';
import { Button } from './Button';
import {
    DiscordCopySearchButton,
    type DiscordSearchTime,
} from './DiscordCopySearchButton';

type SyncControlsProps = {
    onStop: () => void;
    channelName: string | null;
    searchTime: DiscordSearchTime;
};

export function SyncControls({
    onStop,
    channelName,
    searchTime,
}: SyncControlsProps) {
    return (
        <div className="flex justify-between items-center w-full gap-4 shrink-0">
            <Button
                type="button"
                className="flex shrink-0 items-center gap-x-1 text-xs"
                onClick={onStop}
            >
                <FaTimes aria-hidden />
                <span>Stop syncing</span>
            </Button>
            <DiscordCopySearchButton
                channelName={channelName}
                time={searchTime}
            />
        </div>
    );
}
