import type {
    SourceTabInformation,
    SourceTabInformationValid,
} from '../../types';

/** How often the popup re-reads tab information to track status changes. */
export const TAB_INFORMATION_REFETCH_MS = 1000;

/** Narrows a source tab's information to one that has metadata to display. */
export function hasMetadata(
    tabInformation: SourceTabInformation,
): tabInformation is SourceTabInformationValid {
    return tabInformation.metadata !== null;
}
