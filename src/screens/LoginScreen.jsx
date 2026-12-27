import React, { useState } from 'react';
import { AlsicoLogo } from '../assets/Logo';
import { Button } from '../components/Button';
import { StatusBadge } from '../components/StatusBadge';
import { IconUser, IconLock, IconArrowRight, IconShield, IconCheckSquare } from '../assets/Icons';

export function LoginScreen({ users, onLogin }) {
  const [matricule, setMatricule] = useState('4021');
  const [password, setPassword] = useState('••••••');
  const [selectedProfile, setSelectedProfile] = useState('inspectrice');

  const handleSubmit = (e) => {
    e.preventDefault();
    const matched = users.find((u) => u.matricule === matricule.trim());
    if (matched) {
      onLogin(matched);
      return;
    }
    const fallback = users.find((u) => u.role === selectedProfile) || users[0];
    onLogin(fallback);
  };

  const quickSelect = (role) => {
    setSelectedProfile(role);
    const u = users.find((x) => x.role === role);
    if (u) setMatricule(u.matricule);
  };

  return (
    <div className="login-page">
      <div className="login-brand-pane">
        <div>
          <AlsicoLogo width={236} />
          <div
            style={{
              marginTop: 14,
              fontSize: 13,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#0EA5E8',
              fontWeight: 700,
            }}
          >
            Contrôle Qualité Fin de Chaîne
          </div>
        </div>

        <div style={{ margin: '48px 0' }}>
          <h1 style={{ fontSize: 32, lineHeight: 1.2, fontWeight: 800, color: '#FFFFFF', marginBottom: 16 }}>
            Contrôler chaque pièce.
            <br />
            <span style={{ color: '#94A3B8', fontWeight: 500 }}>Sans paperasse en fin de journée.</span>
          </h1>
          <p style={{ fontSize: 15, color: '#7C8EA5', maxWidth: 460, lineHeight: 1.6 }}>
            Interface tablette dédiée aux inspectrices fin de chaîne et superviseurs ALSICO.
            Saisie rapide en un geste, suivi immédiat des retouches, rejets et occurrences de défauts.
          </p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 28 }}>
            <StatusBadge variant="conforme">1 geste = Conforme</StatusBadge>
            <StatusBadge variant="retouche">Multi-défauts</StatusBadge>
            <StatusBadge variant="lavender">1er contrôle / Recontrôle</StatusBadge>
          </div>
        </div>

        <div style={{ fontSize: 12, color: '#64748A', borderTop: '1px solid #1D2D3F', paddingTop: 18 }}>
          Prototype UI/UX · Identité visuelle adaptée de <strong style={{ color: '#94A3B8' }}>Maintix</strong> ·
          Aucune authentification réelle à ce stade.
        </div>
      </div>

      <div className="login-form-pane">
        <div className="login-card">
          <div style={{ marginBottom: 24 }}>
            <span className="section-chip cyan">CONNEXION</span>
            <h2 style={{ fontSize: 24, fontWeight: 700, color: '#FFFFFF', marginTop: 10 }}>
              Identification
            </h2>
            <p style={{ fontSize: 13.5, color: '#7C8EA5', marginTop: 4 }}>
              Saisissez votre matricule ou identifiant pour ouvrir votre poste.
            </p>
          </div>

          <div style={{ marginBottom: 20 }}>
            <div className="field-label">Profil de démonstration</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className={`filter-chip tab ${selectedProfile === 'inspectrice' ? 'active' : ''}`}
                style={{ justifyContent: 'center', minHeight: 48 }}
                onClick={() => quickSelect('inspectrice')}
              >
                <IconCheckSquare size={17} /> Inspectrice
              </button>
              <button
                type="button"
                className={`filter-chip ${selectedProfile === 'superviseur' ? 'active' : ''}`}
                style={{ justifyContent: 'center', minHeight: 48 }}
                onClick={() => quickSelect('superviseur')}
              >
                <IconShield size={17} /> Superviseur
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label className="field-label" htmlFor="login-matricule">Matricule ou identifiant</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748A', display: 'grid' }}>
                  <IconUser size={18} />
                </span>
                <input
                  id="login-matricule"
                  className="input-box"
                  style={{ paddingLeft: 42, fontSize: 16, fontWeight: 600 }}
                  value={matricule}
                  onChange={(e) => setMatricule(e.target.value)}
                  placeholder="Ex. 4021"
                />
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="login-password">Mot de passe</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748A', display: 'grid' }}>
                  <IconLock size={18} />
                </span>
                <input
                  id="login-password"
                  type="password"
                  className="input-box"
                  style={{ paddingLeft: 42, fontSize: 16 }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe"
                />
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" style={{ marginTop: 8, width: '100%' }}>
              Se connecter <IconArrowRight size={19} />
            </Button>
          </form>

          <div
            style={{
              marginTop: 20,
              padding: 12,
              borderRadius: 10,
              background: '#161F31',
              border: '1px solid #253046',
              fontSize: 12,
              color: '#94A3B8',
            }}
          >
            <div><strong style={{ color: '#F0F4F9' }}>Inspectrice :</strong> matricule <span className="mono">4021</span> — Sonia Ben Ali (Chaîne 03)</div>
            <div style={{ marginTop: 4 }}><strong style={{ color: '#F0F4F9' }}>Superviseur :</strong> matricule <span className="mono">1045</span> — Nadia Mansouri</div>
          </div>
        </div>
      </div>
    </div>
  );
}
