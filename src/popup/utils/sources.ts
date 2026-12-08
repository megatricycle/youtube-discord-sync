import type { IconType } from 'react-icons';
import { FaYoutube } from 'react-icons/fa';
import type { SourceId } from '../../types';
import { SpwnIcon } from '../components/SpwnIcon';

export type SourceDescriptor = {
    label: string;
    icon: IconType;
    /** Tailwind text color for the source's icon. */
    iconColor: string;
    /** Shown when a source tab has nothing syncable. */
    guidance: string;
};

/** Shown on the Discord selector page when no source tab can be synced yet. */
export const NO_SOURCE_GUIDANCE =
    'To start, open a YouTube (or other supported sites) livestream VOD.';

/**
 * Presentational details for each source in the popup. Adding a member to
 * `SourceId` breaks this table until the new source is described here.
 */
export const SOURCE_DESCRIPTORS: Record<SourceId, SourceDescriptor> = {
    youtube: {
        label: 'YouTube',
        icon: FaYoutube,
        iconColor: 'text-brand-youtube',
        guidance:
            'To start, go to a YouTube livestream VOD or premiere to start syncing.',
    },
    spwn: {
        label: 'SPWN',
        icon: SpwnIcon,
        iconColor: 'text-brand-spwn',
        guidance: 'To start, go to a SPWN archive stream to start syncing.',
    },
};
