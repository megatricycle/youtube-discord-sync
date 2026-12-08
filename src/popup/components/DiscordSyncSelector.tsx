import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FaClock } from 'react-icons/fa';
import type { SourceTabInformationValid } from '../../types';
import {
    getSourceTabs,
    startManualSync,
    startSourceSync,
} from '../utils/chrome';
import { NO_SOURCE_GUIDANCE, SOURCE_DESCRIPTORS } from '../utils/sources';
import { TAB_INFORMATION_REFETCH_MS } from '../utils/tabInformation';
import { GenericMessagePage } from './GenericMessagePage';
import { Header } from './Header';
import { Loading } from './Loading';
import { SyncListItem } from './SyncListItem';
import { TitleBar } from './TitleBar';

const RETRY = { retry: 15, retryDelay: 250 } as const;

type DiscordSyncSelectorProps = {
    discordTabId: number;
};

export function DiscordSyncSelector({
    discordTabId,
}: DiscordSyncSelectorProps) {
    const queryClient = useQueryClient();

    const { data: sourceTabs, isLoading } = useQuery<
        SourceTabInformationValid[]
    >({
        queryKey: ['sourceTabs'],
        queryFn: getSourceTabs,
        ...RETRY,
        refetchInterval: (query) =>
            query.state.status === 'error' ? false : TAB_INFORMATION_REFETCH_MS,
    });

    function handleSync(sourceTabId: number) {
        void startSourceSync(sourceTabId, discordTabId).then(() => {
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

    function handleManualSync() {
        void startManualSync(discordTabId).then(() => {
            queryClient.invalidateQueries({
                queryKey: ['discordTabInformation'],
            });
            queryClient.invalidateQueries({ queryKey: ['manualSync'] });
        });
    }

    if (isLoading || !sourceTabs) {
        return <Loading />;
    }

    if (!sourceTabs.length) {
        return (
            <GenericMessagePage>
                <p className="mb-4">{NO_SOURCE_GUIDANCE}</p>
                <button
                    type="button"
                    className="p-1 cursor-pointer font-bold text-link hover:text-link-hover"
                    onClick={handleManualSync}
                >
                    ...or sync manually
                </button>
            </GenericMessagePage>
        );
    }

    return (
        <div className="h-full flex flex-col">
            <TitleBar />
            <div
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-themed"
                data-scroll-container
            >
                <div className="p-4">
                    <Header>Sync with</Header>
                    <ul
                        role="list"
                        className="font-bold flex flex-col space-y-1 -mx-4"
                    >
                        {sourceTabs.map((sourceTab) => (
                            <li key={sourceTab.id}>
                                <SyncListItem
                                    icon={
                                        SOURCE_DESCRIPTORS[sourceTab.type].icon
                                    }
                                    iconClassName={
                                        SOURCE_DESCRIPTORS[sourceTab.type]
                                            .iconColor
                                    }
                                    label={sourceTab.metadata.title}
                                    showSyncStatus={false}
                                    onClick={() => handleSync(sourceTab.id)}
                                />
                            </li>
                        ))}
                        <li>
                            <SyncListItem
                                icon={
                                    <span className="flex size-4 shrink-0 items-center justify-center">
                                        <FaClock
                                            aria-hidden
                                            className="size-3"
                                        />
                                    </span>
                                }
                                label="Sync manually"
                                showSyncStatus={false}
                                onClick={handleManualSync}
                            />
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
