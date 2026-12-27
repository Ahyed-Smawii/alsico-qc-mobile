import React from 'react';

export function SectionCard({ chip, chipVariant = '', title, subtitle, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || chip || action) && (
        <div className="card-header">
          <div>
            <div className="card-title">
              {chip && <span className={`section-chip ${chipVariant}`}>{chip}</span>}
              {title}
            </div>
            {subtitle && <div className="card-subtitle">{subtitle}</div>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
