import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
    DiscordTab,
    SourceId,
    SourceTabInformation,
    SourceTabInformationValid,
    SyncOptions,
} from '../../types';
import {
    getCurrentTab,
    getDiscordTabs,
    getSourceTabInformation,
    startSync,
    stopSync,
    updateSyncOptions,
} from '../utils/chrome';
import { SOURCE_DESCRIPTORS } from '../utils/sources';
import { DiscordItem } from './DiscordItem';
import { ErrorPage } from './ErrorPage';
import { GenericMessagePage } from './GenericMessagePage';
import { Loading } from './Loading';
import { SourceSync } from './SourceSync';
import { SyncWithHeader } from './SyncWithHeader';

const RETRY = { retry: 15, retryDelay: 250 } as const;

const TAB_INFORMATION_REFETCH_MS = 1000;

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
    });

    function refresh() {
        queryClient.invalidateQueries({
            queryKey: ['sourceTabInformation', source],
        });
        queryClient.invalidateQueries({ queryKey: ['playbackTimestamp'] });
        queryClient.invalidateQueries({ queryKey: ['discordTabs'] });
    }

    function handleOptionChange(options: Partial<SyncOptions>) {
        if (!tabInformation) {
            return;
        }

        void updateSyncOptions(tabInformation.id, options).then(refresh);
    }

    function handleSync(tabId: number) {
        if (!tabInformation) {
            return;
        }

        void startSync(tabInformation.id, tabId).then(refresh);
    }

    function handleUnsync(tabId: number) {
        if (!tabInformation) {
            return;
        }

        void stopSync(tabInformation.id, tabId).then(refresh);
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
        <div>
            <SourceSync
                tabId={tabInformation.id}
                metadata={tabInformation.metadata}
                options={tabInformation.options}
                onOptionChange={handleOptionChange}
            />
            <hr className="my-4" />
            <SyncWithHeader />
            <div className="font-bold flex flex-col space-y-1 -mx-4">
                {discordTabs.length ? (
                    discordTabs.map((discordTab) => (
                        <DiscordItem
                            key={discordTab.id}
                            tab={discordTab}
                            syncing={
                                tabInformation.syncingDiscordTabIds.includes(
                                    discordTab.id,
                                ) && discordTab.status === 'active'
                            }
                            paused={tabInformation.options.isPaused}
                            syncingElsewhere={
                                discordTab.syncingSourceTabId !== null &&
                                discordTab.syncingSourceTabId !==
                                    tabInformation.id
                            }
                            onSync={() => handleSync(discordTab.id)}
                            onUnsync={() => handleUnsync(discordTab.id)}
                        />
                    ))
                ) : (
                    <div className="pl-4 text-white/50">
                        No Discord tabs open
                    </div>
                )}
            </div>
        </div>
    );
}

function hasMetadata(
    tabInformation: SourceTabInformation,
): tabInformation is SourceTabInformationValid {
    return tabInformation.metadata !== null;
}
