import { useQuery } from '@tanstack/react-query';
import type { DiscordTabInformation, SourceTabInformation } from '../../types';
import {
    getCurrentTab,
    getDiscordTabInformation,
    getSourceTabInformation,
} from '../utils/chrome';
import {
    hasMetadata,
    TAB_INFORMATION_REFETCH_MS,
} from '../utils/tabInformation';
import { DiscordCopySearchButton } from './DiscordCopySearchButton';
import { DiscordSyncSelector } from './DiscordSyncSelector';
import { ErrorPage } from './ErrorPage';
import { Loading } from './Loading';
import { SourceSync } from './SourceSync';

const RETRY = { retry: 15, retryDelay: 250 } as const;

export function Discord() {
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

    const syncingSourceTabId = tabInformation?.syncingSourceTabId ?? null;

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

    if (syncingSourceTabId === null) {
        return <DiscordSyncSelector />;
    }

    if (
        sourceInformationIsLoading ||
        !sourceInformation ||
        sourceInformation.status === 'pending'
    ) {
        return <Loading />;
    }

    if (!hasMetadata(sourceInformation)) {
        return <DiscordSyncSelector />;
    }

    return (
        <div>
            <SourceSync
                tabId={sourceInformation.id}
                metadata={sourceInformation.metadata}
                options={sourceInformation.options}
            />
            <hr className="mb-4" />
            <div className="flex justify-end">
                <DiscordCopySearchButton
                    tabId={sourceInformation.id}
                    channelName={tabInformation.channelName}
                />
            </div>
        </div>
    );
}
