import clsx from 'clsx';
import { APP_NAME } from '../../shared/appInfo';
import logo from '../assets/logo.svg';

type TitleBarProps = {
    className?: string;
};

export function TitleBar({ className }: TitleBarProps) {
    return (
        <div
            className={clsx(
                'bg-titlebar flex items-center gap-x-2 p-4 shrink-0 border-b font-title',
                className,
            )}
        >
            <img src={logo} alt="" width={16} height={16} />
            <span className="font-bold text-base tracking-wide">
                {APP_NAME}
            </span>
        </div>
    );
}
