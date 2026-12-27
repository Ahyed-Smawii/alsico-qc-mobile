import React, { useState } from 'react';
import { SectionCard } from '../components/SectionCard';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { IconLogOut, IconCloud, IconUser } from '../assets/Icons';

export function ProfileSettingsScreen({ user, isOffline, onToggleOffline, onLogout }) {
  const [largeButtons, setLargeButtons] = useState(true);
  const [soundFeedback, setSoundFeedback] = useState(true);
  const [confirmReject, setConfirmReject] = useState(true);

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 8 — Profil et paramètres</strong> · Options adaptées aux tablettes Android industrielles.
        </span>
      </div>

      <div className="grid-2">
        <SectionCard chip="PROFIL" chipVariant="cyan" title="Identité de l'utilisateur">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            <span
              className={`avatar-circle ${user.role === 'superviseur' ? 'lavender' : 'cyan'}`}
              style={{ width: 64, height: 64, fontSize: 22 }}
            >
              {user.initials}
            </span>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#FFFFFF' }}>{user.fullName}</div>
              <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 2 }}>{user.roleLabel}</div>
              <div style={{ marginTop: 6 }}>
                <StatusBadge variant="cyan" dot={false}>Matricule {user.matricule}</StatusBadge>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div className="field-label">Chaîne assignée</div>
              <div className="readonly-box">{user.assignedLine}</div>
            </div>
            <div>
              <div className="field-label">Poste / Équipe</div>
              <div className="readonly-box">{user.shift}</div>
            </div>
          </div>
        </SectionCard>

        <SectionCard chip="SYNCHRO" title="Synchronisation &amp; compte">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="info-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="info-row-icon" style={{ color: isOffline ? '#E69E00' : '#22C55E' }}>
                  <IconCloud size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, color: '#fff' }}>
                    {isOffline ? 'Mode hors ligne (simulé)' : 'Connecté et synchronisé (simulé)'}
                  </div>
                  <div style={{ fontSize: 12, color: '#7C8EA5' }}>Dernière synchro : {user.lastSync}</div>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={onToggleOffline}>
                Tester {isOffline ? 'en ligne' : 'hors ligne'}
              </Button>
            </div>

            <div className="info-row" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="info-row-icon"><IconUser size={18} /></div>
                <div>
                  <div style={{ fontWeight: 600, color: '#fff' }}>Paramètres du compte</div>
                  <div style={{ fontSize: 12, color: '#7C8EA5' }}>Mot de passe et badge gérés ultérieurement</div>
                </div>
              </div>
              <StatusBadge variant="muted" dot={false}>Maquette</StatusBadge>
            </div>

            <Button variant="danger-outline" onClick={onLogout} style={{ marginTop: 8 }}>
              <IconLogOut size={18} /> Se déconnecter
            </Button>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        chip="APPLICATION"
        title="Préférences d'affichage tablette"
        subtitle="Réglages locaux (non persistés en base de données)"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[
            {
              title: 'Grands boutons tactiles (mode atelier)',
              desc: 'Augmente la zone de frappe sur les écrans de contrôle et défauts.',
              val: largeButtons,
              toggle: () => setLargeButtons((v) => !v),
            },
            {
              title: 'Signal sonore / vibration légère (option future)',
              desc: 'Confirmation discrète après enregistrement d’une pièce.',
              val: soundFeedback,
              toggle: () => setSoundFeedback((v) => !v),
            },
            {
              title: 'Confirmation visuelle renforcée pour « Rejeté »',
              desc: 'Met davantage en évidence l’action rare de rejet définitif.',
              val: confirmReject,
              toggle: () => setConfirmReject((v) => !v),
            },
          ].map((opt, idx) => (
            <div key={idx} className="info-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: 14 }}>{opt.title}</div>
                <div style={{ fontSize: 12.5, color: '#7C8EA5' }}>{opt.desc}</div>
              </div>
              <Button
                variant={opt.val ? 'primary' : 'outline'}
                size="sm"
                onClick={opt.toggle}
              >
                {opt.val ? 'Activé' : 'Désactivé'}
              </Button>
            </div>
          ))}
        </div>
      </SectionCard>
    </>
  );
}
