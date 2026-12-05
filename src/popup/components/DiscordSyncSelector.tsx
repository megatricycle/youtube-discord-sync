import { useState } from 'react';
import type { SyncOption } from '../../types';
import { SOURCE_DESCRIPTORS } from '../utils/sources';
import { DiscordLogo } from './DiscordLogo';
import { DiscordSourceSyncPage } from './DiscordSourceSyncPage';
import { Header } from './Header';
import { SyncItem } from './SyncItem';
import { TitleBar } from './TitleBar';

const sourceOptions = (
    Object.keys(SOURCE_DESCRIPTORS) as Array<keyof typeof SOURCE_DESCRIPTORS>
).map((id) => ({ id, ...SOURCE_DESCRIPTORS[id] }));

export function DiscordSyncSelector() {
    const [selectedOption, setSelectedOption] = useState<SyncOption | null>(
        null,
    );

    function handleOptionChange(option: SyncOption) {
        setSelectedOption(option);
    }

    function handlePageBack() {
        setSelectedOption(null);
    }

    if (selectedOption === 'timestamp') {
        // @TODO:
        return (
            <div>
                <TitleBar />
                <p className="pt-4">This feature is not yet implemented.</p>
            </div>
        );
    }

    if (selectedOption) {
        return (
            <DiscordSourceSyncPage
                source={selectedOption}
                onBack={handlePageBack}
            />
        );
    }

    return (
        <div>
            <TitleBar />
            <div className="p-4">
                <Header icon={<DiscordLogo />}>Sync with</Header>
                <ul className="grid grid-cols-3 gap-1 m-auto">
                    {sourceOptions.map((option) => (
                        <li
                            key={option.id}
                            className="flex justify-center items-center"
                        >
                            <SyncItem
                                icon={option.icon}
                                label={option.label}
                                onClick={() => handleOptionChange(option.id)}
                            />
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
