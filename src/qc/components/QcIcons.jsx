import React from 'react';

const base = (size = 20, strokeWidth = 1.8) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
});

export const IconClipboard = ({ size = 18 }) => (
  <svg {...base(size)}>
    <rect x="5" y="4" width="14" height="17" rx="2.5" />
    <path d="M9 4.5V3h6v1.5" />
    <path d="M8.5 12.5l2.3 2.3 4.7-4.8" />
  </svg>
);

export const IconWrench = ({ size = 20 }) => (
  <svg {...base(size, 2)}>
    <path d="M14.7 6.3a4.2 4.2 0 0 0-5.4 5.4L3.6 17.4a2 2 0 0 0 2.9 2.9l5.7-5.7a4.2 4.2 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4 2.1-3.1Z" />
  </svg>
);

export const IconChat = ({ size = 17 }) => (
  <svg {...base(size)}>
    <path d="M20 14.5a2 2 0 0 1-2 2H9l-4.5 3v-3H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2Z" />
  </svg>
);

export const IconClock = ({ size = 16 }) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.2 1.9" />
  </svg>
);

export const IconCube = ({ size = 15 }) => (
  <svg {...base(size)}>
    <path d="M12 2.8 20 7v10l-8 4.2L4 17V7Z" />
    <path d="M4 7l8 4.2L20 7M12 11.2v10" />
  </svg>
);

export const IconArrowLeft = ({ size = 16 }) => (
  <svg {...base(size)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);

export const IconArrowRight = ({ size = 16 }) => (
  <svg {...base(size)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const IconInfo = ({ size = 18 }) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

export const IconPlus = ({ size = 18 }) => (
  <svg {...base(size, 2)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
