import React from 'react';

/**
 * KPI Card preserving Maintix.pdf visual architecture:
 * icon chip top-left, optional ring chart top-right, metric label + bold figure + pill badge bottom.
 */
export function KpiCard({
  icon,
  iconTone = '',
  label,
  value,
  valueTone = '',
  badge,
  badgeTone = 'muted',
  ring = null,
  progress = null,
  subText = null,
}) {
  return (
    <div className="kpi-card">
      <div className="kpi-top">
        <div className={`kpi-icon-box ${iconTone}`}>{icon}</div>
        {ring}
      </div>

      {progress !== null ? (
        <div className="progress-wrap">
          <span className="progress-tag">{Math.round(progress.pct)}%</span>
          <div className="kpi-label">{label}</div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progress.pct))}%` }} />
          </div>
          <div className="kpi-bottom">
            <div className={`kpi-value sm ${valueTone}`}>{value}</div>
            {subText && <span style={{ fontSize: 12, color: '#7C8EA5' }}>{subText}</span>}
          </div>
        </div>
      ) : (
        <div className="kpi-bottom">
          <div>
            <div className="kpi-label">{label}</div>
            <div className={`kpi-value ${valueTone}`}>{value}</div>
            {subText && <div style={{ fontSize: 11.5, color: '#7C8EA5', marginTop: 3 }}>{subText}</div>}
          </div>
          {badge && <span className={`status-badge ${badgeTone}`}>{badge}</span>}
        </div>
      )}
    </div>
  );
}
