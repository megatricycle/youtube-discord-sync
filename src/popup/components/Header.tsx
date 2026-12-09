import { PropsWithChildren } from 'react';

export function Header({ children }: PropsWithChildren) {
    return (
        <div className="font-bold mb-2 flex items-center text-xs/3 text-muted">
            <h2>{children}</h2>
        </div>
    );
}
