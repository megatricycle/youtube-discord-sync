import { PropsWithChildren } from 'react';
import type { IconType } from 'react-icons';
import { TitleBar } from './TitleBar';

type GenericMessagePageProps = PropsWithChildren<{
    icon?: IconType;
    showTitleBar?: boolean;
}>;

export function GenericMessagePage({
    icon: Icon,
    showTitleBar = true,
    children,
}: GenericMessagePageProps) {
    return (
        <div className="h-full flex flex-col">
            {showTitleBar && <TitleBar />}
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-themed">
                <div className="min-h-full flex flex-col justify-center items-center gap-6 p-8">
                    {Icon && <Icon aria-hidden size={64} />}
                    <div className="text-center">{children}</div>
                </div>
            </div>
        </div>
    );
}
