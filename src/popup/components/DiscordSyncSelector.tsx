import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SourceTabInformationValid } from '../../types';
import { getSourceTabs, startSync } from '../utils/chrome';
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
        void startSync(sourceTabId, discordTabId).then(() => {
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

    if (isLoading || !sourceTabs) {
        return <Loading />;
    }

    if (!sourceTabs.length) {
        return (
            <GenericMessagePage>
                <p>{NO_SOURCE_GUIDANCE}</p>
            </GenericMessagePage>
        );
    }

    return (
        <div className="h-full flex flex-col">
            <TitleBar />
            <div
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-slate-950 scrollbar-gutter-auto"
                data-scroll-container
            >
                <div className="p-4">
                    <Header>Sync with</Header>
                    <div className="font-bold flex flex-col space-y-1 -mx-4">
                        {sourceTabs.map((sourceTab) => (
                            <SyncListItem
                                key={sourceTab.id}
                                icon={SOURCE_DESCRIPTORS[sourceTab.type].icon}
                                iconClassName={
                                    SOURCE_DESCRIPTORS[sourceTab.type].iconColor
                                }
                                label={sourceTab.metadata.title}
                                showSyncStatus={false}
                                onClick={() => handleSync(sourceTab.id)}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
