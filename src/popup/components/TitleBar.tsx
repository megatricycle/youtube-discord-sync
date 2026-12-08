import clsx from 'clsx';
import logo from '../assets/logo.svg';

type TitleBarProps = {
    className?: string;
};

export function TitleBar({ className }: TitleBarProps) {
    return (
        <div
            className={clsx(
                'bg-indigo-950 flex items-center gap-x-2 p-4 shrink-0 border-b border-gray-700',
                className,
            )}
        >
            <img src={logo} alt="" width={16} height={16} />
            <span className="font-bold text-xs">Discord Time Machine</span>
        </div>
    );
}
