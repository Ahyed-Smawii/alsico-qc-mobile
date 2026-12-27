import React from 'react';
import { IconCube } from './QcIcons';
import { buildGarmentAlt } from '../config/garmentCatalogue';

/**
 * Local garment technical flat or neutral placeholder.
 * Pins are drawn only when the assigned garment provides verified coordinates
 * (percentages of the image box); no marker is derived from a selected defect.
 */
export function GarmentDiagram({
  garment = null,
  pins = [],
  tone = 'retouche',
  className = '',
  compact = false,
}) {
  if (!garment) {
    return (
      <div
        className={`qc-garment-figure qc-garment-placeholder ${compact ? 'compact' : ''} ${className}`.trim()}
        role="img"
        aria-label="Aucune illustration de vêtement associée"
        data-testid="garment-placeholder"
      >
        <span className="qc-garment-placeholder-icon" aria-hidden="true">
          <IconCube size={compact ? 15 : 26} />
        </span>
        <span className="qc-garment-placeholder-title">Aucune illustration</span>
        {!compact && <span className="qc-garment-placeholder-hint">Sélectionnez un dessin technique</span>}
      </div>
    );
  }

  const haloRadius = Math.max(garment.width, garment.height) * 0.024;
  const dotRadius = Math.max(garment.width, garment.height) * 0.011;

  return (
    <div
      className={`qc-garment-figure ${className}`.trim()}
      data-garment-id={garment.id}
      data-garment-views={garment.views.join(',')}
    >
      <img className="qc-garment-img" src={garment.image} alt={buildGarmentAlt(garment)} draggable={false} />
      {pins.length > 0 && (
        // Same viewBox + meet fit as the image so verified coordinates land on the drawing.
        <svg
          className="qc-garment-pins"
          viewBox={`0 0 ${garment.width} ${garment.height}`}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
          focusable="false"
        >
          {pins.map((pin, index) => {
            const cx = (pin.x / 100) * garment.width;
            const cy = (pin.y / 100) * garment.height;
            return (
              <g key={`${pin.x}-${pin.y}-${index}`} className={`qc-garment-pin ${tone}`}>
                <circle className="qc-garment-pin-halo" cx={cx} cy={cy} r={haloRadius} />
                <circle className="qc-garment-pin-dot" cx={cx} cy={cy} r={dotRadius} />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
