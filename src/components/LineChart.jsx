import React from 'react';

/**
 * Smooth SVG Line Chart matching the Remaining Useful Life chart in Maintix.pdf.
 */
export function LineChart({
  data = [],
  color = '#0EA5E8',
  min = 0,
  max = 100,
  height = 210,
  unit = '%',
  highlightIndex = null,
}) {
  const w = 680;
  const h = height;
  const padL = 44;
  const padR = 18;
  const padT = 26;
  const padB = 30;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const span = Math.max(1, max - min);

  const coords = data.map((d, i) => [
    padL + (data.length > 1 ? (i * innerW) / (data.length - 1) : innerW / 2),
    padT + ((max - d.value) / span) * innerH,
  ]);

  let pathD = '';
  if (coords.length > 0) {
    pathD = `M ${coords[0][0]},${coords[0][1]}`;
    for (let i = 1; i < coords.length; i++) {
      const cx = (coords[i - 1][0] + coords[i][0]) / 2;
      pathD += ` C ${cx},${coords[i - 1][1]} ${cx},${coords[i][1]} ${coords[i][0]},${coords[i][1]}`;
    }
  }

  const ticks = [min, min + span * 0.25, min + span * 0.5, min + span * 0.75, max].map(Math.round);
  const hl = highlightIndex !== null && coords[highlightIndex] ? highlightIndex : Math.max(0, coords.length - 2);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="Courbe d'évolution">
      {ticks.map((t, i) => {
        const y = padT + ((max - t) / span) * innerH;
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#252E3F" strokeDasharray="3 3" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fill="#64748A" fontSize="10.5">{t}{unit}</text>
          </g>
        );
      })}
      {pathD && (
        <path d={pathD} fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
      )}
      {coords[hl] && (
        <g>
          <line
            x1={coords[hl][0]}
            y1={coords[hl][1]}
            x2={coords[hl][0]}
            y2={h - padB}
            stroke="#94A3B8"
            strokeDasharray="3 3"
          />
          <circle cx={coords[hl][0]} cy={coords[hl][1]} r="5" fill={color} stroke="#080B12" strokeWidth="2" />
          <rect x={coords[hl][0] - 24} y={coords[hl][1] - 31} width="48" height="22" rx="5" fill="#7C8EA5" />
          <text
            x={coords[hl][0]}
            y={coords[hl][1] - 16}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="700"
          >
            {data[hl].value}{unit}
          </text>
        </g>
      )}
      {data.map((d, i) => (
        <text
          key={i}
          x={coords[i][0]}
          y={h - 8}
          textAnchor="middle"
          fill="#64748A"
          fontSize="10.5"
        >
          {d.label}
        </text>
      ))}
    </svg>
  );
}
