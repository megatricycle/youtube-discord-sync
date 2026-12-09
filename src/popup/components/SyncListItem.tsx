import clsx from 'clsx';
import type { IconType } from 'react-icons';
import { FaSyncAlt } from 'react-icons/fa';

type SyncListItemProps = {
    icon?: IconType;
    iconClassName?: string;
    label: string;
    ariaLabel?: string;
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
    ariaLabel,
    syncing = false,
    paused = false,
    syncingElsewhere = false,
    showSyncStatus = true,
    disabled = false,
    onClick,
}: SyncListItemProps) {
    const isDisabled = disabled || syncingElsewhere;

    return (
        // `aria-disabled` rather than `disabled`, so the row stays focusable and
        // its status text is still announced; the click handler is what actually
        // blocks the interaction.
        <button
            className="cursor-pointer w-full text-left px-4 py-2 flex justify-between items-center aria-disabled:cursor-default aria-disabled:opacity-50 hover:bg-highlight/20 focus-visible:bg-highlight/20 aria-disabled:hover:bg-transparent aria-disabled:focus-visible:bg-transparent text-nowrap overflow-hidden gap-2"
            aria-label={label ? undefined : ariaLabel}
            aria-disabled={isDisabled || undefined}
            onClick={isDisabled ? undefined : onClick}
        >
            <span className="overflow-hidden text-ellipsis flex min-w-0 flex-1 items-center gap-2">
                {Icon && (
                    <Icon
                        aria-hidden
                        className={clsx('size-4 shrink-0', iconClassName)}
                    />
                )}
                <span className="overflow-hidden text-ellipsis">{label}</span>
            </span>
            {showSyncStatus && (
                <span className="w-16 shrink-0 text-right flex justify-end">
                    {syncing && (
                        <span
                            className="text-syncing inline-flex items-center"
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
                            className="inline-flex items-center"
                            data-syncing="other"
                        >
                            <FaSyncAlt aria-hidden className="size-3.5" />
                            <span className="sr-only">
                                Syncing in another tab
                            </span>
                        </span>
                    )}
                </span>
            )}
        </button>
    );
}
