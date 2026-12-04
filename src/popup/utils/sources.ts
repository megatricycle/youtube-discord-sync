import type { IconType } from 'react-icons';
import { FaBroadcastTower, FaYoutube } from 'react-icons/fa';
import type { SourceId } from '../../types';

export type SourceDescriptor = {
    label: string;
    icon: IconType;
    /** Shown when a source tab has nothing syncable. */
    guidance: string;
    /** Shown on the Discord selector page for this source. */
    discordGuidance: string;
};

/**
 * Presentational details for each source in the popup. Adding a member to
 * `SourceId` breaks this table until the new source is described here.
 */
export const SOURCE_DESCRIPTORS: Record<SourceId, SourceDescriptor> = {
    youtube: {
        label: 'YouTube',
        icon: FaYoutube,
        guidance:
            'To start, go to a YouTube livestream VOD or premiere to start syncing.',
        discordGuidance:
            'To start, open this extension in a YouTube livestream VOD tab.',
    },
    spwn: {
        label: 'SPWN',
        icon: FaBroadcastTower,
        guidance: 'To start, go to a SPWN archive stream to start syncing.',
        discordGuidance:
            'To start, open this extension in a SPWN archive stream tab.',
    },
};
