import type { SourceId } from '../../types';
import { SOURCE_DESCRIPTORS } from '../utils/sources';
import { GenericMessagePage } from './GenericMessagePage';

type DiscordSourceSyncPageProps = {
    source: SourceId;
    onBack?: () => void;
};

export function DiscordSourceSyncPage({
    source,
    onBack,
}: DiscordSourceSyncPageProps) {
    const descriptor = SOURCE_DESCRIPTORS[source];

    return (
        <GenericMessagePage icon={descriptor.icon} onBack={onBack}>
            <p>{descriptor.discordGuidance}</p>
        </GenericMessagePage>
    );
}
