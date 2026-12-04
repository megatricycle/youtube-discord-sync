import { useQuery } from '@tanstack/react-query';
import { FaPause, FaPlay } from 'react-icons/fa';
import type { SourceMetadataBase, SyncOptions } from '../../types';
import { getPlaybackTimestamp } from '../utils/chrome';
import { ClearButton } from './ClearButton';

type SourceSyncProps = {
    tabId: number;
    /**
     * Only `title` is guaranteed. `thumbnail` and `channelTitle` are
     * YouTube-only metadata, so a source that does not provide them renders
     * the card without a background image or subtitle.
     */
    metadata: Pick<SourceMetadataBase, 'title'> & {
        thumbnail?: string | null;
        channelTitle?: string | null;
    };
    options: SyncOptions;
    onOptionChange?: (option: Partial<SyncOptions>) => void;
};

export function SourceSync({
    tabId,
    metadata,
    options,
    onOptionChange,
}: SourceSyncProps) {
    // The background caches the timestamp reported by the content script, so
    // this is a registry read rather than a message to another tab.
    const { data: timestamp } = useQuery({
        queryKey: ['playbackTimestamp', tabId],
        queryFn: () => getPlaybackTimestamp(tabId),
        refetchInterval: 500,
        retry: false,
    });

    const currentTimestamp = timestamp ? new Date(timestamp) : null;

    function handleTogglePause() {
        if (!onOptionChange) {
            return;
        }

        onOptionChange({ isPaused: !options.isPaused });
    }

    function handleOffsetChange(offset: number) {
        if (!onOptionChange) {
            return;
        }

        onOptionChange({ offset });
    }

    const readonly = !onOptionChange;

    return (
        <div>
            <div
                data-sync-card
                className="-mx-4 -mt-4 w-[calc(100%+2rem)] h-40 bg-gray-700 bg-cover bg-center relative mb-4"
                style={{
                    backgroundImage: metadata.thumbnail
                        ? `url(${metadata.thumbnail})`
                        : undefined,
                }}
            >
                <div className="w-full h-full bg-[rgba(0,0,0,0.75)] absolute top-0 left-0 p-4 flex flex-col justify-between pb-4">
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
                        {!readonly && (
                            <ClearButton
                                className="text-xl"
                                aria-label={
                                    options.isPaused
                                        ? 'Resume syncing'
                                        : 'Pause syncing'
                                }
                                onClick={handleTogglePause}
                            >
                                {options.isPaused ? <FaPlay /> : <FaPause />}
                            </ClearButton>
                        )}
                    </div>
                </div>
            </div>
            <div className="mb-4">
                <div className="flex items-center">
                    <span className="mr-2">Offset:</span>
                    {readonly ? (
                        <span>{options.offset} seconds</span>
                    ) : (
                        <>
                            <input
                                className="w-15 py-1 px-2 mr-2 bg-[rgba(0,0,0,0.3)]"
                                type="number"
                                value={options.offset}
                                onChange={(e) =>
                                    handleOffsetChange(parseInt(e.target.value))
                                }
                            />
                            <span> seconds</span>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
