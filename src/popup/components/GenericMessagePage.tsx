import { PropsWithChildren, ReactNode } from 'react';
import { IconType } from 'react-icons';
import { Button } from './Button';
import { TitleBar } from './TitleBar';

type GenericMessagePageProps = PropsWithChildren<{
    icon?: IconType | ReactNode;
    onBack?: () => void;
    showTitleBar?: boolean;
}>;

export function GenericMessagePage({
    icon: Icon,
    onBack,
    showTitleBar = true,
    children,
}: GenericMessagePageProps) {
    const hasButtons = !!onBack;

    const isReactIcon = typeof Icon === 'function';

    return (
        <div className="h-full flex flex-col">
            {showTitleBar && <TitleBar />}
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-themed">
                <div className="min-h-full flex flex-col justify-center items-center gap-6 p-8">
                    {isReactIcon ? <Icon aria-hidden size={64} /> : Icon}
                    <div className="text-center">{children}</div>
                    {hasButtons && (
                        <div className="flex justify-center gap-4">
                            {onBack && (
                                <Button onClick={onBack}>Go back</Button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
