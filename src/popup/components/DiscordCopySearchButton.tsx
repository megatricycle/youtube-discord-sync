import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FaCheck, FaRegCopy } from 'react-icons/fa';
import { getPlaybackTimestamp } from '../utils/chrome';
import { playbackTimestamp } from '../utils/queryKeys';
import { Button } from './Button';

type DiscordCopySearchButtonProps = {
    channelName: string | null;
    tabId?: number;
    timestamp?: string | null;
};

const FEEDBACK_MS = 1500;

type CopyStatus = 'idle' | 'copied' | 'failed';

function formatDiscordDay(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
}

function discordSearchQuery(
    timestamp: string,
    channelName: string | null,
): string | null {
    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const day = `during:${formatDiscordDay(date)}`;

    return channelName ? `${day} in:${channelName}` : day;
}

export function DiscordCopySearchButton({
    tabId,
    timestamp: timestampProp,
    channelName,
}: DiscordCopySearchButtonProps) {
    const [status, setStatus] = useState<CopyStatus>('idle');

    const { data: queriedTimestamp } = useQuery({
        queryKey: playbackTimestamp(tabId),
        queryFn: () => getPlaybackTimestamp(tabId!),
        enabled: tabId !== undefined,
    });

    const timestamp =
        timestampProp !== undefined ? timestampProp : queriedTimestamp;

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

    function initializeStatusTimer() {
        if (status === 'idle') {
            return;
        }

        const timer = setTimeout(() => setStatus('idle'), FEEDBACK_MS);

        return () => clearTimeout(timer);
    }

    useEffect(initializeStatusTimer, [status]);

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
