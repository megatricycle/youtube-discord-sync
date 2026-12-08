import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FaDiscord } from 'react-icons/fa';
import type { DiscordTab, SourceId, SourceTabInformation } from '../../types';
import {
    getCurrentTab,
    getDiscordTabs,
    getSourceTabInformation,
    startSourceSync,
    stopSourceSync,
} from '../utils/chrome';
import { SOURCE_DESCRIPTORS } from '../utils/sources';
import {
    hasMetadata,
    TAB_INFORMATION_REFETCH_MS,
} from '../utils/tabInformation';
import { ErrorPage } from './ErrorPage';
import { GenericMessagePage } from './GenericMessagePage';
import { Header } from './Header';
import { Loading } from './Loading';
import { SourceSync } from './SourceSync';
import { SyncListItem } from './SyncListItem';

const RETRY = { retry: 15, retryDelay: 250 } as const;

type SourcePageProps = {
    source: SourceId;
};

/**
 * The popup page for any source tab. Source-specific copy and icon come from
 * `SOURCE_DESCRIPTORS`; everything else is shared.
 */
export function SourcePage({ source }: SourcePageProps) {
    const queryClient = useQueryClient();
    const descriptor = SOURCE_DESCRIPTORS[source];

    const {
        data: tabInformation,
        error: tabInformationError,
        isLoading: tabInformationIsLoading,
    } = useQuery<SourceTabInformation>({
        queryKey: ['sourceTabInformation', source],
        queryFn: async () => {
            const currentTab = await getCurrentTab();

            return getSourceTabInformation(currentTab.id!);
        },
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : TAB_INFORMATION_REFETCH_MS,
    });

    const { data: discordTabs, isLoading: discordTabsIsLoading } = useQuery<
        DiscordTab[]
    >({
        queryKey: ['discordTabs'],
        queryFn: getDiscordTabs,
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : TAB_INFORMATION_REFETCH_MS,
    });

    function refresh() {
        queryClient.invalidateQueries({
            queryKey: ['sourceTabInformation', source],
        });
        queryClient.invalidateQueries({ queryKey: ['playbackTimestamp'] });
        queryClient.invalidateQueries({ queryKey: ['discordTabs'] });
    }

    function handleSync(tabId: number) {
        if (!tabInformation) {
            return;
        }

        void startSourceSync(tabInformation.id, tabId).then(refresh);
    }

    function handleUnsync(tabId: number) {
        if (!tabInformation) {
            return;
        }

        void stopSourceSync(tabInformation.id, tabId).then(refresh);
    }

    function toggleSync(tabId: number) {
        if (!tabInformation) {
            return;
        }

        if (tabInformation.syncingDiscordTabIds.includes(tabId)) {
            handleUnsync(tabId);
        } else {
            handleSync(tabId);
        }
    }

    if (tabInformationError || tabInformation?.status === 'error') {
        return <ErrorPage />;
    }

    const isLoading = tabInformationIsLoading || discordTabsIsLoading;

    if (
        isLoading ||
        !tabInformation ||
        !discordTabs ||
        tabInformation.status === 'pending'
    ) {
        return <Loading />;
    }

    if (!hasMetadata(tabInformation)) {
        return (
            <GenericMessagePage icon={descriptor.icon}>
                <p>{descriptor.guidance}</p>
            </GenericMessagePage>
        );
    }

    return (
        <div className="h-full flex flex-col">
            <SourceSync
                tabId={tabInformation.id}
                metadata={tabInformation.metadata}
                options={tabInformation.options}
            />
            <hr className="m-0" />

            {discordTabs.length ? (
                <div className="p-4 grow overflow-auto scrollbar-themed">
                    <Header>Sync with</Header>
                    <ul
                        role="list"
                        className="font-bold flex flex-col space-y-1 -mx-4"
                    >
                        {discordTabs.map((discordTab) => {
                            const syncing =
                                tabInformation.syncingDiscordTabIds.includes(
                                    discordTab.id,
                                ) && discordTab.status === 'active';

                            return (
                                <li key={discordTab.id}>
                                    <SyncListItem
                                        icon={FaDiscord}
                                        iconClassName="text-brand-discord"
                                        label={discordTab.channelName ?? ''}
                                        ariaLabel={
                                            discordTab.serverName ??
                                            'Unnamed Discord tab'
                                        }
                                        syncing={syncing}
                                        paused={tabInformation.options.isPaused}
                                        syncingElsewhere={
                                            discordTab.syncOwner !== null &&
                                            !(
                                                discordTab.syncOwner.kind ===
                                                    'source' &&
                                                discordTab.syncOwner
                                                    .sourceTabId ===
                                                    tabInformation.id
                                            )
                                        }
                                        disabled={discordTab.status === 'error'}
                                        onClick={() =>
                                            toggleSync(discordTab.id)
                                        }
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : (
                <GenericMessagePage showTitleBar={false}>
                    To start, open a channel in a web Discord tab.
                </GenericMessagePage>
            )}
        </div>
    );
}
