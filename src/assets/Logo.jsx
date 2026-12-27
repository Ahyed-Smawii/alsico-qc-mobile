import React from 'react';

/**
 * ALSICO QC geometric wordmark modeled directly after the MAINTIX logo in Maintix.pdf.
 * Bold white sans-serif lettering paired with a crisp circular QC emblem.
 */
export function AlsicoLogo({ width = 196, compact = false }) {
  if (compact) {
    return (
      <svg viewBox="0 0 40 40" width={width} height={width} fill="none" aria-label="ALSICO QC">
        <circle cx="20" cy="20" r="16" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 3" opacity="0.9" />
        <path d="M12 20.5L17.5 26L28.5 14.5" stroke="#0EA5E8" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 250 42" width={width} height={(width * 42) / 250} fill="none" aria-label="ALSICO QC">
      <text
        x="0"
        y="32"
        fill="#FFFFFF"
        fontFamily="Inter, Roboto, Arial, sans-serif"
        fontWeight="800"
        fontSize="30"
        letterSpacing="1.2"
      >
        ALSICO
      </text>
      <g transform="translate(148, 4)">
        <rect x="0" y="3" width="48" height="27" rx="7" fill="#11212E" stroke="#0EA5E8" strokeWidth="2" />
        <text
          x="24"
          y="22.5"
          textAnchor="middle"
          fill="#0EA5E8"
          fontFamily="Inter, Roboto, Arial, sans-serif"
          fontWeight="800"
          fontSize="16"
          letterSpacing="0.8"
        >
          QC
        </text>
      </g>
      <g transform="translate(208, 4)">
        <circle cx="17" cy="17" r="14.5" stroke="#FFFFFF" strokeWidth="2.2" strokeDasharray="4 3" opacity="0.9" />
        <path d="M10.5 17.5L15 22L24 12.5" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
