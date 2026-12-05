import { PropsWithChildren, ReactNode } from 'react';

type HeaderProps = {
    icon?: ReactNode;
};

export function Header({ icon, children }: PropsWithChildren<HeaderProps>) {
    return (
        <div className="font-bold mb-2 flex items-center gap-x-2 text-xs/3">
            {icon}
            <h2>{children}</h2>
        </div>
    );
}
