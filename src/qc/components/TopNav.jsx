import React from 'react';
import { IconClipboard, IconClock } from './QcIcons';
import { IconSettings } from '../../assets/Icons';

const TABS = [
  { id: 'inspection', label: 'Inspection' },
  { id: 'planning', label: 'Planning' },
  { id: 'orders', label: 'Ordres' },
  { id: 'history', label: 'Historique' },
];

const LOCAL_STATUS_TITLE =
  'Données enregistrées sur cet appareil — synchronisation externe non configurée';
const LOCAL_STATUS_ARIA =
  'Données enregistrées sur cet appareil — synchronisation externe non configurée';

export function TopNav({ view, onNavigate, onOpenSettings, settingsOpen = false, clock, user }) {
  return (
    <header className="qc-topnav">
      <div className="qc-brand">
        <div className="qc-brand-badge" aria-hidden="true">A</div>
        <div className="qc-brand-text">
          <div className="qc-brand-name">ALSICO <span>QC</span></div>
          <div className="qc-brand-sub">CONTRÔLE FINAL</div>
        </div>
      </div>

      <nav className="qc-nav-tabs" aria-label="Navigation principale">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`qc-nav-tab ${view === tab.id ? 'active' : ''}`}
            aria-current={view === tab.id ? 'page' : undefined}
            onClick={() => onNavigate(tab.id)}
          >
            {tab.id === 'inspection' && <IconClipboard size={17} />}
            {tab.label}
          </button>
        ))}
      </nav>

      <div className="qc-nav-right">
        <span
          className="qc-nav-meta qc-nav-sync"
          title={LOCAL_STATUS_TITLE}
          aria-label={LOCAL_STATUS_ARIA}
        >
          Données locales
        </span>
        <span className="qc-nav-meta" title="Heure de la tablette">
          <IconClock size={15} />
          {clock}
        </span>
        <div className="qc-nav-user">
          <div className="qc-avatar" aria-hidden="true">{user.initials}</div>
          <div className="qc-user-text">
            <div className="qc-user-name">{user.name}</div>
            <div className="qc-user-role">{user.roleLine}</div>
          </div>
        </div>
        <button
          type="button"
          className={`qc-nav-settings ${settingsOpen ? 'active' : ''}`}
          aria-label="Paramètres"
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          title="Paramètres"
          onClick={onOpenSettings}
        >
          <IconSettings size={19} />
        </button>
      </div>
    </header>
  );
}
