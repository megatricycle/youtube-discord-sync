import { skipToken, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FaCheck, FaRegCopy } from 'react-icons/fa';
import { getPlaybackTimestamp } from '../utils/chrome';
import { formatLocalDate } from '../utils/dateTime';
import { playbackTimestamp } from '../utils/queryKeys';
import { Button } from './Button';

export type DiscordSearchTime =
    | { kind: 'source'; sourceTabId: number }
    | { kind: 'manual'; timestamp: string };

type DiscordCopySearchButtonProps = {
    channelName: string | null;
    time: DiscordSearchTime;
};

const FEEDBACK_MS = 1500;

type CopyStatus = 'idle' | 'copied' | 'failed';

function discordSearchQuery(
    timestamp: string,
    channelName: string | null,
): string | null {
    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    // Discord's search has no time-of-day range: `after:` and `before:` only
    // take dates and return nothing for a timestamp, so the query narrows to the
    // day and the message itself is found by scrolling.
    const day = `during:${formatLocalDate(date)}`;

    return channelName ? `${day} in:${channelName}` : day;
}

export function DiscordCopySearchButton({
    channelName,
    time,
}: DiscordCopySearchButtonProps) {
    const [status, setStatus] = useState<CopyStatus>('idle');

    const sourceTabId = time.kind === 'source' ? time.sourceTabId : undefined;

    const { data: liveTimestamp } = useQuery({
        queryKey: playbackTimestamp(sourceTabId),
        queryFn:
            sourceTabId === undefined
                ? skipToken
                : () => getPlaybackTimestamp(sourceTabId),
    });

    const timestamp = time.kind === 'manual' ? time.timestamp : liveTimestamp;

    const query =
        timestamp === null || timestamp === undefined
            ? null
            : discordSearchQuery(timestamp, channelName);

    async function handleCopy() {
        if (!query) {
            return;
        }

        try {
            await navigator.clipboard.writeText(query);

            setStatus('copied');
        } catch (error) {
            console.error('Failed to copy the Discord search query', error);

            setStatus('failed');
        }
    }

    function scheduleStatusReset() {
        if (status === 'idle') {
            return;
        }

        const timer = setTimeout(() => setStatus('idle'), FEEDBACK_MS);

        return () => clearTimeout(timer);
    }

    useEffect(scheduleStatusReset, [status]);

    const label =
        status === 'copied'
            ? 'Copied!'
            : status === 'failed'
              ? 'Copy failed'
              : 'Copy Discord search';

    return (
        <>
            <Button
                type="button"
                className="flex shrink-0 items-center gap-x-1 text-xs"
                onClick={handleCopy}
                title="Copy a Discord search to jump to a closer message and shorten scrolling time"
                disabled={!query}
            >
                {status === 'copied' ? (
                    <FaCheck aria-hidden />
                ) : (
                    <FaRegCopy aria-hidden />
                )}
                <span>{label}</span>
            </Button>
            <span role="status" className="sr-only">
                {status === 'copied'
                    ? 'Copied to clipboard'
                    : status === 'failed'
                      ? 'Copy failed'
                      : ''}
            </span>
        </>
    );
}
