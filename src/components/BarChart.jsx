import React from 'react';

export function BarChart({ items = [], unit = '' }) {
  const maxVal = Math.max(1, ...items.map((i) => i.count));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {items.map((item, idx) => (
        <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, fontSize: 13 }}>
            <span style={{ color: '#F0F4F9', fontWeight: 500 }}>{item.label}</span>
            <span className="mono" style={{ color: '#94A3B8', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
              {item.count}{unit}
            </span>
          </div>
          <div style={{ height: 10, borderRadius: 999, background: '#1F293A', overflow: 'hidden' }}>
            <div
              style={{
                width: `${(item.count / maxVal) * 100}%`,
                height: '100%',
                borderRadius: 999,
                background: item.color || '#0EA5E8',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
