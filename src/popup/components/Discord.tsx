import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FaDiscord, FaTimes } from 'react-icons/fa';
import type { DiscordTabInformation, SourceTabInformation } from '../../types';
import {
    getCurrentTab,
    getDiscordTabInformation,
    getSourceTabInformation,
    stopSourceSync,
} from '../utils/chrome';
import {
    hasMetadata,
    TAB_INFORMATION_REFETCH_MS,
} from '../utils/tabInformation';
import { Button } from './Button';
import { DiscordCopySearchButton } from './DiscordCopySearchButton';
import { DiscordSyncSelector } from './DiscordSyncSelector';
import { ErrorPage } from './ErrorPage';
import { Loading } from './Loading';
import { ManualSync } from './ManualSync';
import { SourceSync } from './SourceSync';

const RETRY = { retry: 15, retryDelay: 250 } as const;

export function Discord() {
    const queryClient = useQueryClient();

    const {
        data: tabInformation,
        error: tabInformationError,
        isLoading: tabInformationIsLoading,
    } = useQuery<DiscordTabInformation>({
        queryKey: ['discordTabInformation'],
        queryFn: async () => {
            const currentTab = await getCurrentTab();

            return getDiscordTabInformation(currentTab.id!);
        },
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : TAB_INFORMATION_REFETCH_MS,
    });

    const syncOwner = tabInformation?.syncOwner ?? null;
    const syncingSourceTabId =
        syncOwner?.kind === 'source' ? syncOwner.sourceTabId : null;

    function handleStopSourceSync() {
        if (syncOwner?.kind !== 'source' || !tabInformation) {
            return;
        }

        void stopSourceSync(syncOwner.sourceTabId, tabInformation.id).then(
            () => {
                queryClient.invalidateQueries({
                    queryKey: ['discordTabInformation'],
                });
                queryClient.invalidateQueries({
                    queryKey: ['sourceTabInformation'],
                });
                queryClient.invalidateQueries({ queryKey: ['discordTabs'] });
                queryClient.invalidateQueries({
                    queryKey: ['playbackTimestamp'],
                });
            },
        );
    }

    const {
        data: sourceInformation,
        error: sourceInformationError,
        isLoading: sourceInformationIsLoading,
    } = useQuery<SourceTabInformation>({
        queryKey: ['sourceTabInformation', syncingSourceTabId],
        queryFn: () => getSourceTabInformation(syncingSourceTabId!),
        enabled: syncingSourceTabId !== null,
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : TAB_INFORMATION_REFETCH_MS,
    });

    if (tabInformationError || sourceInformationError) {
        return <ErrorPage />;
    }

    if (!tabInformation || tabInformationIsLoading) {
        return <Loading />;
    }

    if (syncOwner === null) {
        return <DiscordSyncSelector discordTabId={tabInformation.id} />;
    }

    if (syncOwner.kind === 'manual') {
        return (
            <ManualSync
                discordTabId={tabInformation.id}
                channelName={tabInformation.channelName}
            />
        );
    }

    if (
        sourceInformationIsLoading ||
        !sourceInformation ||
        sourceInformation.status === 'pending'
    ) {
        return <Loading />;
    }

    if (!hasMetadata(sourceInformation)) {
        return <DiscordSyncSelector discordTabId={tabInformation.id} />;
    }

    return (
        <div className="h-full flex flex-col">
            <SourceSync
                tabId={sourceInformation.id}
                metadata={sourceInformation.metadata}
                options={sourceInformation.options}
            />
            <hr className="m-0" />
            <div className="p-4 flex flex-col justify-between grow">
                <div className="font-bold flex min-w-0 items-center gap-2 text-nowrap overflow-hidden">
                    <FaDiscord
                        aria-hidden
                        className="size-4 shrink-0 text-brand-discord"
                    />
                    <span className="overflow-hidden text-ellipsis">
                        {tabInformation.channelName ?? ''}
                    </span>
                </div>
                <div className="flex justify-between items-center w-full">
                    <Button
                        type="button"
                        className="flex shrink-0 items-center gap-x-1 text-xs"
                        onClick={handleStopSourceSync}
                    >
                        <FaTimes aria-hidden />
                        <span>Stop syncing</span>
                    </Button>
                    <DiscordCopySearchButton
                        tabId={sourceInformation.id}
                        channelName={tabInformation.channelName}
                    />
                </div>
            </div>
        </div>
    );
}
