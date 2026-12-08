import type { SerializedMetadata, SourceMetadataBase } from '../types';

/**
 * Metadata crosses the popup and storage boundaries as JSON, where a `Date`
 * cannot survive, so both timestamp fields travel as ISO strings.
 */
export function serializeMetadata<T extends SourceMetadataBase>(
    metadata: T | null,
): SerializedMetadata<T> | null {
    if (!metadata) {
        return null;
    }

    const { startDateTime, endDateTime, ...rest } = metadata;

    return {
        ...rest,
        startDateTime: startDateTime.toISOString(),
        endDateTime: endDateTime.toISOString(),
    };
}
