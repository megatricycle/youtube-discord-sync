import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FaPause, FaPlay } from 'react-icons/fa';
import type { SourceMetadataBase, SourceSyncOptions } from '../../types';
import { getPlaybackTimestamp, updateSourceSyncOptions } from '../utils/chrome';
import { ClearButton } from './ClearButton';

type SourceSyncProps = {
    tabId: number;
    metadata: Pick<SourceMetadataBase, 'title'> & {
        thumbnail?: string | null;
        channelTitle?: string | null;
    };
    options: SourceSyncOptions;
};

export function SourceSync({ tabId, metadata, options }: SourceSyncProps) {
    const queryClient = useQueryClient();

    // The background caches the timestamp reported by the content script, so
    // this is a registry read rather than a message to another tab.
    const { data: timestamp } = useQuery({
        queryKey: ['playbackTimestamp', tabId],
        queryFn: () => getPlaybackTimestamp(tabId),
        refetchInterval: 500,
        retry: false,
    });

    const currentTimestamp = timestamp ? new Date(timestamp) : null;

    function handleOptionChange(option: Partial<SourceSyncOptions>) {
        void updateSourceSyncOptions(tabId, option).then(() => {
            // Prefix match: the Discord popup keys its equivalent query by
            // source tab id, the source popup by source type.
            queryClient.invalidateQueries({
                queryKey: ['sourceTabInformation'],
            });
            queryClient.invalidateQueries({ queryKey: ['playbackTimestamp'] });
            queryClient.invalidateQueries({ queryKey: ['discordTabs'] });
        });
    }

    function handleTogglePause() {
        handleOptionChange({ isPaused: !options.isPaused });
    }

    function handleOffsetChange(offset: number) {
        handleOptionChange({ offset });
    }

    return (
        <div className="shrink-0">
            <div
                data-sync-card
                className="w-full h-40 bg-overlay bg-cover bg-center relative p-4"
                style={{
                    backgroundImage: metadata.thumbnail
                        ? `url(${metadata.thumbnail})`
                        : undefined,
                }}
            >
                <div className="w-full h-full bg-overlay absolute top-0 left-0 p-4 flex flex-col justify-between pb-4">
                    <div className="mb-2 text-xs">
                        <p className="font-bold mb-1 line-clamp-2">
                            {metadata.title}
                        </p>
                        {metadata.channelTitle && (
                            <p className="line-clamp-2">
                                {metadata.channelTitle}
                            </p>
                        )}
                    </div>
                    <div className="flex justify-between items-center">
                        <div>
                            {currentTimestamp && (
                                <div className="text-xs">
                                    {currentTimestamp.toLocaleString()}
                                </div>
                            )}
                        </div>
                        <ClearButton
                            className="text-xl"
                            aria-label={
                                options.isPaused
                                    ? 'Resume syncing'
                                    : 'Pause syncing'
                            }
                            onClick={handleTogglePause}
                        >
                            {options.isPaused ? (
                                <FaPlay aria-hidden />
                            ) : (
                                <FaPause aria-hidden />
                            )}
                        </ClearButton>
                    </div>
                </div>
            </div>
            <div className="p-4">
                <div className="flex items-center">
                    <label className="mr-2" htmlFor="sync-offset">
                        Offset:
                    </label>
                    <input
                        id="sync-offset"
                        className="w-15 py-1 px-2 mr-2 bg-input border"
                        type="number"
                        value={options.offset}
                        onChange={(e) =>
                            handleOffsetChange(parseInt(e.target.value))
                        }
                    />
                    <span> seconds</span>
                </div>
            </div>
        </div>
    );
}
