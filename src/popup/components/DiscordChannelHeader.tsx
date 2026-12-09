import clsx from 'clsx';
import { FaDiscord } from 'react-icons/fa';

type DiscordChannelHeaderProps = {
    channelName: string | null;
    className?: string;
};

export function DiscordChannelHeader({
    channelName,
    className,
}: DiscordChannelHeaderProps) {
    return (
        <div
            className={clsx(
                'font-bold flex min-w-0 items-center gap-2 text-nowrap overflow-hidden',
                className,
            )}
        >
            <FaDiscord
                aria-hidden
                className="size-4 shrink-0 text-brand-discord"
            />
            <span className="overflow-hidden text-ellipsis">
                {channelName ?? ''}
            </span>
        </div>
    );
}
