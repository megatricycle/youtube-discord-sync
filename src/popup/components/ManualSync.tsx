import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FaDiscord, FaPause, FaPlay, FaTimes } from 'react-icons/fa';
import type { ManualSyncInformation } from '../../types';
import {
    getManualSync,
    stopManualSync,
    updateManualSync,
} from '../utils/chrome';
import { Button } from './Button';
import { ClearButton } from './ClearButton';
import { DiscordCopySearchButton } from './DiscordCopySearchButton';
import { ErrorPage } from './ErrorPage';
import { Loading } from './Loading';

const RETRY = { retry: 15, retryDelay: 250 } as const;

/** Faster than the tab-information poll so the read-only clock ticks smoothly. */
const MANUAL_SYNC_REFETCH_MS = 500;

type ManualSyncProps = {
    discordTabId: number;
    channelName: string | null;
};

/** Formats an ISO instant as the local value a `datetime-local` input expects. */
function toLocalInputValue(iso: string): string {
    const date = new Date(iso);
    const pad = (value: number) => String(value).padStart(2, '0');

    return (
        `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
}

/**
 * The page shown when a Discord tab is driven by a user-supplied clock. The
 * datetime input mirrors the live virtual "now": read-only while playing and
 * editable while paused. Playback itself happens in the background service
 * worker; this page only reads and mutates its state.
 */
export function ManualSync({ discordTabId, channelName }: ManualSyncProps) {
    const queryClient = useQueryClient();

    const {
        data: manualSync,
        error,
        isLoading,
    } = useQuery<ManualSyncInformation | null>({
        queryKey: ['manualSync', discordTabId],
        queryFn: () => getManualSync(discordTabId),
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : MANUAL_SYNC_REFETCH_MS,
    });

    const playing = !!manualSync && !manualSync.isPaused;

    // Editable draft while paused, so the poll cannot clobber what is typed.
    // While playing the input mirrors the authoritative live clock instead.
    const [draft, setDraft] = useState('');

    useEffect(() => {
        if (manualSync?.isPaused) {
            setDraft(toLocalInputValue(manualSync.currentDateTime));
        }
    }, [manualSync?.isPaused, manualSync?.currentDateTime]);

    function refresh() {
        queryClient.invalidateQueries({
            queryKey: ['manualSync', discordTabId],
        });
        queryClient.invalidateQueries({ queryKey: ['discordTabInformation'] });
    }

    function handleTimeChange(value: string) {
        setDraft(value);

        if (!value) {
            return;
        }

        void updateManualSync(discordTabId, {
            currentDateTime: new Date(value).toISOString(),
        }).then(refresh);
    }

    function handleTogglePause() {
        if (!manualSync) {
            return;
        }

        void updateManualSync(discordTabId, {
            isPaused: !manualSync.isPaused,
        }).then(refresh);
    }

    function handleStop() {
        void stopManualSync(discordTabId).then(() => {
            queryClient.invalidateQueries({
                queryKey: ['manualSync', discordTabId],
            });
            queryClient.invalidateQueries({
                queryKey: ['discordTabInformation'],
            });
            queryClient.invalidateQueries({
                queryKey: ['sourceTabInformation'],
            });
            queryClient.invalidateQueries({ queryKey: ['discordTabs'] });
            queryClient.invalidateQueries({ queryKey: ['playbackTimestamp'] });
        });
    }

    if (error) {
        return <ErrorPage />;
    }

    if (isLoading || !manualSync) {
        return <Loading />;
    }

    const inputValue = playing
        ? toLocalInputValue(manualSync.currentDateTime)
        : draft;

    return (
        <div className="h-full overflow-y-auto scrollbar-themed">
            <div className="min-h-full flex flex-col">
                <div className="px-4 py-8 flex flex-col items-center justify-center gap-4">
                    <ClearButton
                        type="button"
                        className="text-3xl"
                        aria-label={
                            manualSync.isPaused
                                ? 'Resume syncing'
                                : 'Pause syncing'
                        }
                        onClick={handleTogglePause}
                    >
                        {manualSync.isPaused ? (
                            <FaPlay aria-hidden />
                        ) : (
                            <FaPause aria-hidden />
                        )}
                    </ClearButton>
                    <label className="sr-only" htmlFor="manual-sync-datetime">
                        Date and time
                    </label>
                    <input
                        id="manual-sync-datetime"
                        className="cursor-text w-full px-4 py-2 bg-input border text-lg"
                        type="datetime-local"
                        step={1}
                        value={inputValue}
                        readOnly={playing}
                        onChange={(event) =>
                            handleTimeChange(event.target.value)
                        }
                    />
                </div>
                <hr className="m-0" />
                <div className="p-4 grow flex flex-col justify-between">
                    <div className="font-bold flex min-w-0 items-center gap-2 text-nowrap overflow-hidden shrink-0">
                        <FaDiscord
                            aria-hidden
                            className="size-4 shrink-0 text-brand-discord"
                        />
                        <span className="overflow-hidden text-ellipsis">
                            {channelName ?? ''}
                        </span>
                    </div>
                    <div className="flex justify-between items-center w-full gap-4 shrink-0">
                        <Button
                            type="button"
                            className="flex items-center gap-x-1 text-xs"
                            onClick={handleStop}
                        >
                            <FaTimes aria-hidden />
                            <span>Stop syncing</span>
                        </Button>
                        <DiscordCopySearchButton
                            timestamp={manualSync.currentDateTime}
                            channelName={channelName}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
