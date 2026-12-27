import React from 'react';

/**
 * Architectural Technical CAD Flat of the active workwear jacket:
 * "Blouson de travail MEWA manches longues — Marine" (BL-MEWA-240-NV).
 *
 * Functional visual reference — allows optional zone highlighting during defect qualification.
 * Clearly labeled as indicative (non-contractual reference until official CAD flats are provided).
 */
export const GARMENT_ZONES = [
  { id: 'col-zip', num: '01', label: 'Col & zip' },
  { id: 'poches', num: '02', label: 'Poches' },
  { id: 'manches', num: '03', label: 'Manches & coutures' },
  { id: 'ourlet', num: '04', label: 'Ourlet & bas' },
];

export function GarmentFlatIllustration({ activeZones = [], onToggleZone, interactive = false }) {
  const isOn = (id) => activeZones.includes(id);
  const strokeMain = '#F4F1EA';
  const strokeSeam = 'rgba(244, 241, 234, 0.42)';
  const brass = '#E2B478';

  const zoneStyle = (id) => ({
    fill: isOn(id) ? 'rgba(226, 180, 120, 0.28)' : 'transparent',
    stroke: isOn(id) ? brass : 'transparent',
    strokeWidth: isOn(id) ? 2 : 0,
    cursor: interactive ? 'pointer' : 'default',
  });

  const handleClick = (id) => {
    if (interactive && onToggleZone) onToggleZone(id);
  };

  return (
    <div className="wa-flat-wrap">
      <svg
        className="wa-flat-svg"
        viewBox="0 0 360 320"
        fill="none"
        role="img"
        aria-label="Dessin technique à plat du blouson de travail MEWA manches longues"
      >
        {/* Subtle technical alignment crosshair (drafting board precision) */}
        <line x1="180" y1="8" x2="180" y2="308" stroke="rgba(244,241,234,0.10)" strokeWidth="1" strokeDasharray="3 5" />
        <line x1="22" y1="158" x2="338" y2="158" stroke="rgba(244,241,234,0.08)" strokeWidth="1" strokeDasharray="3 5" />

        {/* --- Sleeve Left (set-in articulated workwear sleeve) --- */}
        <path
          d="M98 54 L46 86 L24 238 L66 246 L94 128 L98 112"
          fill="#223044"
          stroke={strokeMain}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Sleeve Left Cuff */}
        <path d="M24 226 L67 234 L66 246 L24 238 Z" stroke={strokeMain} strokeWidth="1.6" fill="#1C2738" />
        {/* Elbow articulation seam */}
        <path d="M36 164 L80 171" stroke={strokeSeam} strokeWidth="1" strokeDasharray="3 3" />

        {/* --- Sleeve Right --- */}
        <path
          d="M262 54 L314 86 L336 238 L294 246 L266 128 L262 112"
          fill="#223044"
          stroke={strokeMain}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Sleeve Right Cuff */}
        <path d="M336 226 L293 234 L294 246 L336 238 Z" stroke={strokeMain} strokeWidth="1.6" fill="#1C2738" />
        {/* Elbow articulation seam */}
        <path d="M324 164 L280 171" stroke={strokeSeam} strokeWidth="1" strokeDasharray="3 3" />

        {/* --- Torso Body --- */}
        <path
          d="M142 36 L98 54 L94 276 L266 276 L262 54 L218 36 Z"
          fill="#223044"
          stroke={strokeMain}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />

        {/* Yoke & Shoulder Panel Seam */}
        <path d="M97 96 L263 96" stroke={strokeSeam} strokeWidth="1.1" />
        {/* Side Panel Seams */}
        <path d="M114 96 L112 252" stroke={strokeSeam} strokeWidth="1" strokeDasharray="3 3" />
        <path d="M246 96 L248 252" stroke={strokeSeam} strokeWidth="1" strokeDasharray="3 3" />

        {/* Waistband Hem */}
        <rect x="94" y="252" width="172" height="24" fill="#1C2738" stroke={strokeMain} strokeWidth="1.8" />
        <line x1="94" y1="258" x2="266" y2="258" stroke={strokeSeam} strokeWidth="0.9" strokeDasharray="2 3" />
        {/* Brass Waist Tab Snaps */}
        <circle cx="110" cy="264" r="3" fill={brass} />
        <circle cx="250" cy="264" r="3" fill={brass} />

        {/* Center Storm Placket & Concealed Zipper */}
        <rect x="171" y="54" width="18" height="222" fill="#1C2738" stroke={strokeMain} strokeWidth="1.4" />
        <line x1="180" y1="54" x2="180" y2="252" stroke={strokeSeam} strokeWidth="1" strokeDasharray="2 2" />
        {/* Brass Snap Studs on Placket */}
        {[74, 118, 162, 206, 264].map((cy) => (
          <circle key={cy} cx="180" cy={cy} r="2.6" fill={brass} />
        ))}

        {/* Structured Workwear Stand Collar */}
        <path
          d="M142 36 L149 20 L211 20 L218 36 L180 58 Z"
          fill="#1C2738"
          stroke={strokeMain}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M142 36 L171 54 L180 42 L189 54 L218 36" stroke={strokeMain} strokeWidth="1.4" />

        {/* Dual Chest Pockets with Flaps & Rivets */}
        <g>
          <rect x="115" y="114" width="44" height="50" rx="2" stroke={strokeMain} strokeWidth="1.5" fill="#1E2B3D" />
          <path d="M115 114 L159 114 L159 130 L137 136 L115 130 Z" stroke={strokeMain} strokeWidth="1.4" fill="#26364D" />
          <circle cx="137" cy="127" r="2.2" fill={brass} />
        </g>
        <g>
          <rect x="201" y="114" width="44" height="50" rx="2" stroke={strokeMain} strokeWidth="1.5" fill="#1E2B3D" />
          <path d="M201 114 L245 114 L245 130 L223 136 L201 130 Z" stroke={strokeMain} strokeWidth="1.4" fill="#26364D" />
          <circle cx="223" cy="127" r="2.2" fill={brass} />
        </g>

        {/* Lower Welt Side Pockets */}
        <path d="M114 198 L152 206" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M246 198 L208 206" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />

        {/* Interactive Highlight Overlays */}
        <rect x="142" y="14" width="76" height="86" rx="4" style={zoneStyle('col-zip')} onClick={() => handleClick('col-zip')} />
        <rect x="108" y="108" width="144" height="62" rx="4" style={zoneStyle('poches')} onClick={() => handleClick('poches')} />
        <rect x="18" y="66" width="74" height="184" rx="4" style={zoneStyle('manches')} onClick={() => handleClick('manches')} />
        <rect x="268" y="66" width="74" height="184" rx="4" style={zoneStyle('manches')} onClick={() => handleClick('manches')} />
        <rect x="88" y="244" width="184" height="38" rx="4" style={zoneStyle('ourlet')} onClick={() => handleClick('ourlet')} />

        {/* Crisp Callout Zone Pins (01–04) */}
        {[
          { id: 'col-zip', num: '01', cx: 180, cy: 32 },
          { id: 'poches', num: '02', cx: 223, cy: 148 },
          { id: 'manches', num: '03', cx: 56, cy: 152 },
          { id: 'ourlet', num: '04', cx: 180, cy: 294 },
        ].map((pin) => {
          const active = isOn(pin.id);
          return (
            <g
              key={pin.id}
              onClick={() => handleClick(pin.id)}
              style={{ cursor: interactive ? 'pointer' : 'default' }}
            >
              <circle
                cx={pin.cx}
                cy={pin.cy}
                r="11"
                fill={active ? brass : '#182230'}
                stroke={active ? brass : strokeMain}
                strokeWidth="1.5"
              />
              <text
                x={pin.cx}
                y={pin.cy + 3.5}
                textAnchor="middle"
                fill={active ? '#181410' : strokeMain}
                fontFamily="Consolas, monospace"
                fontSize="9.5"
                fontWeight="700"
              >
                {pin.num}
              </text>
            </g>
          );
        })}
      </svg>

      {interactive && (
        <div className="wa-zone-strip" aria-label="Repères de zones du vêtement (optionnel)">
          {GARMENT_ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              className={`wa-zone-btn ${isOn(z.id) ? 'active' : ''}`}
              onClick={() => handleClick(z.id)}
              aria-pressed={isOn(z.id)}
            >
              <span className="wa-zone-num">{z.num}</span>
              <span>{z.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="wa-disclaimer">
        {interactive
          ? 'Zones optionnelles — cliquer pour localiser (repères indicatifs non contractuels)'
          : 'Dessin technique indicatif · BL-MEWA-240-NV'}
      </div>
    </div>
  );
}
