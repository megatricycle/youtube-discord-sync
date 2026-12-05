import type { IconType } from 'react-icons';

export const SpwnIcon: IconType = ({ size = '1em', color, ...props }) => (
    <svg
        {...props}
        color={color}
        width={size}
        height={size}
        viewBox="0 0 33.361099 19.499821"
        xmlns="http://www.w3.org/2000/svg"
        fill="currentColor"
    >
        <path
            d="M 32.829181,4.0957037 V -4.2814214e-6 H 2.0684219 C 0.91599689,-8.9728142e-04 -1.1141416e-7,0.92855872 -1.1141416e-7,2.0326287 v 6.568887 c 0,1.074518 0.82736200141416,1.9466683 1.92069701141416,2.0344193 l 27.3034841,2.14993 v 2.61556 H 0.32502889 v 4.09839 H 31.292641 c 1.15242,0 2.06846,-0.93035 2.06846,-2.03442 v -6.567991 c 0,-1.0754153 -0.8274,-1.9475653 -1.9207,-2.0344243 L 4.1368779,6.7408087 V 4.1261457 H 32.829181 Z"
            fillRule="nonzero"
        />
    </svg>
);
