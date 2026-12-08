import clsx from 'clsx';
import { ButtonHTMLAttributes } from 'react';

export function Button({
    className,
    ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
    return (
        <button
            className={clsx(
                'cursor-pointer py-1 px-2 bg-gray-800 rounded-xs border border-gray-700',
                className,
            )}
            {...props}
        />
    );
}
