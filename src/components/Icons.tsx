import type { ReactNode } from 'react';

function Svg({ children, filled }: { children: ReactNode; filled?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export const IconSettings = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
  </Svg>
);
export const IconShuffle = () => (
  <Svg>
    <path d="M3 7h3.5c2 0 3.2 1 4.5 3l2 4c1.3 2 2.5 3 4.5 3H21M3 17h3.5c2 0 3.2-1 4.5-3M13 8c1.3-1.4 2.5-2 4.5-2H21M18.5 3.5 21 6l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" />
  </Svg>
);
export const IconInfo = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.5v.01" />
  </Svg>
);
export const IconPlay = () => (
  <Svg>
    <path d="M8 5.5v13l11-6.5z" />
  </Svg>
);
export const IconChevronDown = () => (
  <Svg>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);
export const IconHome = () => (
  <Svg>
    <path d="M4 11 12 4l8 7M6 9.5V20h12V9.5" />
  </Svg>
);
export const IconCompass = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </Svg>
);
export const IconHeart = ({ filled }: { filled?: boolean }) => (
  <Svg filled={filled}>
    <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z" />
  </Svg>
);
export const IconBolt = () => (
  <Svg>
    <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" />
  </Svg>
);
export const IconMountain = () => (
  <Svg>
    <path d="M4 14l4-4 4 4 4-8 4 8M3 20h18" />
  </Svg>
);
export const IconSmile = () => (
  <Svg>
    <circle cx="12" cy="12" r="8" />
    <path d="M9 10h.01M15 10h.01M8.5 14.5c2 2 5 2 7 0" />
  </Svg>
);
export const IconCastle = () => (
  <Svg>
    <path d="M5 20V9l3 2V6l4 3 4-3v5l3-2v11z" />
  </Svg>
);
export const IconRocket = () => (
  <Svg>
    <path d="M12 3c3 2 5 6 5 10l-2 3H9l-2-3c0-4 2-8 5-10z" />
    <path d="M10 20h4" />
  </Svg>
);
