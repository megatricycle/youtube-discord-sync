import clsx from 'clsx';
import type { ReactNode } from 'react';
import type { IconType } from 'react-icons';
import { FaSyncAlt } from 'react-icons/fa';

type SyncListItemProps = {
    icon?: IconType | ReactNode;
    iconClassName?: string;
    label: string;
    syncing?: boolean;
    paused?: boolean;
    syncingElsewhere?: boolean;
    showSyncStatus?: boolean;
    disabled?: boolean;
    onClick?: () => void;
};

export function SyncListItem({
    icon: Icon,
    iconClassName,
    label,
    syncing = false,
    paused = false,
    syncingElsewhere = false,
    showSyncStatus = true,
    disabled = false,
    onClick,
}: SyncListItemProps) {
    const isDisabled = disabled || syncingElsewhere;

    return (
        <button
            className="cursor-pointer w-full text-left px-4 py-2 flex justify-between items-center  disabled:cursor-default disabled:hover:bg-transparent disabled:[&>*:first-child]:opacity-50 hover:bg-sky-700/20 text-nowrap overflow-hidden gap-2"
            disabled={isDisabled}
            onClick={isDisabled ? undefined : onClick}
        >
            <div className="overflow-hidden text-ellipsis flex min-w-0 flex-1 items-center gap-2">
                {Icon &&
                    (typeof Icon === 'function' ? (
                        <Icon
                            aria-hidden
                            className={clsx('size-4 shrink-0', iconClassName)}
                        />
                    ) : (
                        Icon
                    ))}
                <span className="overflow-hidden text-ellipsis">{label}</span>
            </div>
            {showSyncStatus && (
                <div className="w-16 shrink-0 text-right flex justify-end">
                    {syncing && (
                        <span
                            className="text-emerald-400 inline-flex items-center"
                            data-syncing="current"
                        >
                            <FaSyncAlt
                                aria-hidden
                                className={clsx(
                                    'size-3.5',
                                    !paused && 'motion-safe:animate-spin-slow',
                                )}
                            />
                            <span className="sr-only">
                                {paused
                                    ? 'Syncing with this tab (paused)'
                                    : 'Syncing with this tab'}
                            </span>
                        </span>
                    )}
                    {syncingElsewhere && (
                        <span
                            className="text-white/50 inline-flex items-center"
                            data-syncing="other"
                        >
                            <FaSyncAlt aria-hidden className="size-3.5" />
                            <span className="sr-only">
                                Syncing in another tab
                            </span>
                        </span>
                    )}
                </div>
            )}
        </button>
    );
}
