import React from 'react';

const base = (size = 20, props = {}) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
  ...props,
});

export const IconHome = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5" /></svg>
);

export const IconCheckSquare = ({ size = 20 }) => (
  <svg {...base(size)}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M9 12l2 2 4-4" /></svg>
);

export const IconCheck = ({ size = 20, strokeWidth = 2.4 }) => (
  <svg {...base(size, { strokeWidth })}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export const IconAlertTriangle = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
);

export const IconXCircle = ({ size = 20 }) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="9" /><path d="M15 9l-6 6M9 9l6 6" /></svg>
);

export const IconUndo = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M3 8h11a5 5 0 010 10h-3" /><path d="M7 4L3 8l4 4" /></svg>
);

export const IconRefresh = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M21 12a9 9 0 01-15.5 6.3L3 16" /><path d="M3 12A9 9 0 0118.5 5.7L21 8" /><path d="M21 3v5h-5M3 21v-5h5" /></svg>
);

export const IconHistory = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M3 12a9 9 0 103-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></svg>
);

export const IconReport = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
);

export const IconChart = ({ size = 20 }) => (
  <svg {...base(size)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M6 14l3-4 3 3 3-5 3 4" /></svg>
);

export const IconUsers = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></svg>
);

export const IconShield = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg>
);

export const IconSettings = ({ size = 20 }) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
);

export const IconSearch = ({ size = 18 }) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);

export const IconBell = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" /></svg>
);

export const IconCamera = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" /><circle cx="12" cy="13" r="4" /></svg>
);

export const IconImage = ({ size = 20 }) => (
  <svg {...base(size)}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="M21 15l-4.5-4.5L6 20" /></svg>
);

export const IconList = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
);

export const IconLayers = ({ size = 20 }) => (
  <svg {...base(size)}><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></svg>
);

export const IconMenu = ({ size = 22 }) => (
  <svg {...base(size)}><path d="M3 6h18M3 12h18M3 18h18" /></svg>
);

export const IconX = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M18 6L6 18M6 6l12 12" /></svg>
);

export const IconEdit = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>
);

export const IconCloud = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z" /></svg>
);

export const IconLogOut = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
);

export const IconArrowRight = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M5 12h14M13 5l7 7-7 7" /></svg>
);

export const IconPlay = ({ size = 18 }) => (
  <svg {...base(size)}><polygon points="6 4 20 12 6 20 6 4" /></svg>
);

export const IconSwap = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M17 2l4 4-4 4" /><path d="M3 11V9a4 4 0 014-4h14" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a4 4 0 01-4 4H3" /></svg>
);

export const IconUser = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
);

export const IconLock = ({ size = 18 }) => (
  <svg {...base(size)}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>
);

export const IconVolume = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M11 5L6.5 9H3v6h3.5L11 19V5z" /><path d="M15.5 8.5a5 5 0 010 7" /><path d="M18.5 5.5a9 9 0 010 13" /></svg>
);

export const IconVolumeOff = ({ size = 20 }) => (
  <svg {...base(size)}><path d="M11 5L6.5 9H3v6h3.5L11 19V5z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></svg>
);
