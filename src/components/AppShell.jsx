import React, { useState } from 'react';
import { AlsicoLogo } from '../assets/Logo';
import {
  IconHome,
  IconCheckSquare,
  IconList,
  IconReport,
  IconHistory,
  IconChart,
  IconSettings,
  IconShield,
  IconSearch,
  IconBell,
  IconCloud,
  IconMenu,
  IconLogOut,
} from '../assets/Icons';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'OF Actif / Accueil', icon: IconHome },
  { id: 'inspection', label: 'Contrôle', icon: IconCheckSquare, badge: 'Principal' },
  { id: 'defects', label: 'Sélection défauts', icon: IconList },
  { id: 'summary', label: 'Synthèse session', icon: IconReport },
  { id: 'history', label: 'Historique', icon: IconHistory },
  { id: 'reports', label: 'Rapports', icon: IconChart },
];

export function AppShell({
  activeScreen,
  onNavigate,
  user,
  onLogout,
  breadcrumb,
  isOffline = false,
  onToggleOffline,
  reworkPending = 0,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNav = (id) => {
    setSidebarOpen(false);
    onNavigate(id);
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <AlsicoLogo width={196} />
          <div className="sidebar-subtitle">Contrôle Qualité Fin de Chaîne</div>
        </div>

        <nav className="nav-list" aria-label="Navigation principale">
          <div className="nav-section-label">Inspection</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={20} />
                <span>{item.label}</span>
                {item.id === 'inspection' && reworkPending > 0 ? (
                  <span className="nav-btn-badge">{reworkPending} ret.</span>
                ) : item.badge ? (
                  <span className="nav-btn-badge">{item.badge}</span>
                ) : null}
              </button>
            );
          })}

          <div className="nav-section-label">Administration</div>
          <button
            type="button"
            className={`nav-btn supervisor-link ${activeScreen === 'supervisor' ? 'active' : ''}`}
            onClick={() => handleNav('supervisor')}
          >
            <IconShield size={20} />
            <span>Superviseur</span>
            <span
              className="nav-btn-badge"
              style={{ background: 'rgba(167,138,249,0.2)', color: '#C4B5FD' }}
            >
              Concept
            </span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activeScreen === 'profile' ? 'active' : ''}`}
            onClick={() => handleNav('profile')}
          >
            <IconSettings size={20} />
            <span>Profil &amp; Paramètres</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="user-pill"
            onClick={() => handleNav('profile')}
            title="Voir le profil"
          >
            <span className={`avatar-circle ${user.role === 'superviseur' ? 'lavender' : 'cyan'}`}>
              {user.initials}
            </span>
            <div className="user-pill-info">
              <div className="user-pill-name">{user.fullName}</div>
              <div className="user-pill-role">Mat. {user.matricule} · {user.roleLabel}</div>
            </div>
          </button>
          <button
            type="button"
            className="icon-btn-flat"
            onClick={onLogout}
            title="Déconnexion (écran 1)"
            aria-label="Déconnexion"
          >
            <IconLogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <IconMenu size={22} />
            </button>
            <div className="breadcrumb">
              ALSICO QC / <strong>{breadcrumb}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <div className="search-pill">
              <span style={{ color: '#0EA5E8', display: 'grid' }}><IconSearch size={16} /></span>
              <input type="text" placeholder="Rechercher un OF, réf..." aria-label="Rechercher" />
            </div>

            <button
              type="button"
              className={`sync-indicator ${isOffline ? 'offline' : ''}`}
              onClick={onToggleOffline}
              title="Basculer l'état simulé de synchronisation (maquette)"
            >
              <IconCloud size={15} />
              <span>{isOffline ? 'Hors ligne (simulé)' : 'Synchronisé (simulé)'}</span>
            </button>

            <button
              type="button"
              className="icon-circle-btn"
              title="Alertes qualité"
              aria-label="Alertes qualité"
              onClick={() => handleNav('supervisor')}
            >
              <IconBell size={18} />
            </button>
          </div>
        </header>

        <main className="page-content">
          {children}
        </main>
      </div>
    </div>
  );
}
