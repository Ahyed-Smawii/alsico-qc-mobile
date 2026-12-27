import React from 'react';

/**
 * Pure SVG Donut / Ring Chart modeled on Maintix.pdf (zero chart library overhead — fast on old Android tablets).
 */
export function DonutChart({ segments = [], size = 160, strokeWidth = 14, centerTitle, centerSub }) {
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);

  let offset = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerTitle || 'Graphique en anneau'}>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="#222B3B"
        strokeWidth={strokeWidth}
      />
      {total > 0 && segments.map((seg, i) => {
        const val = Math.max(0, seg.value);
        if (val === 0) return null;
        const frac = val / total;
        const dash = frac * circumference;
        const currentOffset = offset;
        offset += dash;
        return (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${dash} ${circumference}`}
            strokeDashoffset={-currentOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        );
      })}
      {centerTitle && (
        <text
          x={cx}
          y={centerSub ? cy - 2 : cy + 5}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={size > 120 ? 18 : 13}
          fontWeight="700"
        >
          {centerTitle}
        </text>
      )}
      {centerSub && (
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize={size > 120 ? 11.5 : 9.5}
          fontWeight="500"
        >
          {centerSub}
        </text>
      )}
    </svg>
  );
}
