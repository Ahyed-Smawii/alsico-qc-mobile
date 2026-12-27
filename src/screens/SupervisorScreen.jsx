import React, { useState } from 'react';
import { KpiCard } from '../components/KpiCard';
import { SectionCard } from '../components/SectionCard';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { FilterChip } from '../components/FilterChip';
import { Button } from '../components/Button';
import { IconLayers, IconCheckSquare, IconAlertTriangle, IconUsers, IconCheck } from '../assets/Icons';
import { SUPERVISOR_LINES, SUPERVISOR_PERMISSIONS } from '../mock-data/supervisorData';

export function SupervisorScreen({ users, defects, historyRecords, onValidateRecord }) {
  const [tab, setTab] = useState('lignes');

  const totalControlled = SUPERVISOR_LINES.reduce((s, l) => s + l.controle, 0);
  const totalConformes = SUPERVISOR_LINES.reduce((s, l) => s + l.conforme, 0);
  const totalRetouche = SUPERVISOR_LINES.reduce((s, l) => s + l.retouche, 0);
  const totalOcc = SUPERVISOR_LINES.reduce((s, l) => s + l.occurrences, 0);

  return (
    <>
      <div className="proto-bar" style={{ borderColor: 'rgba(167,138,249,0.45)', background: 'rgba(167,138,249,0.08)', color: '#C4B5FD' }}>
        <span>
          <strong>Écran 9 — Interface Superviseur (conceptuel)</strong> · Aucune gestion réelle de droits ou d&apos;authentification implémentée.
        </span>
        <StatusBadge variant="lavender" dot={false}>Espace Superviseur</StatusBadge>
      </div>

      <section className="kpi-grid">
        <KpiCard icon={<IconLayers size={21} />} iconTone="cyan" label="Chaînes actives" value="3 / 4" valueTone="cyan" badge="1 arrêtée" />
        <KpiCard icon={<IconCheckSquare size={21} />} iconTone="green" label="Pièces conformes (jour)" value={totalConformes} valueTone="green" badge={`${totalControlled ? Math.round((totalConformes / totalControlled) * 100) : 0} %`} badgeTone="conforme" />
        <KpiCard icon={<IconAlertTriangle size={21} />} iconTone="amber" label="Pièces en retouche (jour)" value={totalRetouche} valueTone="amber" badge="Chaîne 02 alerte" badgeTone="retouche" />
        <KpiCard icon={<IconUsers size={21} />} iconTone="lavender" label="Occurrences défauts (jour)" value={totalOcc} valueTone="lavender" subText="Total multi-chaînes" />
      </section>

      <div className="chip-row">
        <FilterChip tab active={tab === 'lignes'} onClick={() => setTab('lignes')}>Suivi des chaînes</FilterChip>
        <FilterChip tab active={tab === 'revue'} onClick={() => setTab('revue')}>Revue &amp; validation</FilterChip>
        <FilterChip tab active={tab === 'utilisateurs'} onClick={() => setTab('utilisateurs')}>Utilisateurs &amp; droits</FilterChip>
        <FilterChip tab active={tab === 'catalogue'} onClick={() => setTab('catalogue')}>Catalogue des défauts</FilterChip>
      </div>

      {tab === 'lignes' && (
        <div className="grid-2">
          {SUPERVISOR_LINES.map((l) => {
            const pct = l.controle > 0 ? Math.round((l.conforme / l.controle) * 100) : 0;
            const tone = l.statut === 'Alerte retouche' ? 'retouche' : l.statut === 'Normal' ? 'conforme' : 'muted';
            return (
              <div key={l.id} className={`accent-card ${tone}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF' }}>{l.ligne}</div>
                  <StatusBadge variant={tone}>{l.statut}</StatusBadge>
                </div>
                <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 12 }}>
                  Inspectrice : <strong style={{ color: '#E2E8F0' }}>{l.inspectrice}</strong>
                  {' · '}OF : <span className="mono" style={{ color: '#38BDF8' }}>{l.numeroOF}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, textAlign: 'center' }}>
                  <div className="readonly-box" style={{ padding: 8 }}>
                    <div style={{ fontSize: 10, color: '#64748A' }}>Contrôlé</div>
                    <div className="mono" style={{ fontWeight: 700 }}>{l.controle}</div>
                  </div>
                  <div className="readonly-box" style={{ padding: 8 }}>
                    <div style={{ fontSize: 10, color: '#22C55E' }}>Conforme</div>
                    <div className="mono" style={{ fontWeight: 700, color: '#22C55E' }}>{l.conforme}</div>
                  </div>
                  <div className="readonly-box" style={{ padding: 8 }}>
                    <div style={{ fontSize: 10, color: '#E69E00' }}>Retouche</div>
                    <div className="mono" style={{ fontWeight: 700, color: '#E69E00' }}>{l.retouche}</div>
                  </div>
                  <div className="readonly-box" style={{ padding: 8 }}>
                    <div style={{ fontSize: 10, color: '#A78AF9' }}>Occ. déf.</div>
                    <div className="mono" style={{ fontWeight: 700, color: '#A78AF9' }}>{l.occurrences}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 12, color: '#7C8EA5' }}>
                  <span>Taux conforme : <strong style={{ color: '#F0F4F9' }}>{pct} %</strong></span>
                  <span>Synchro : {l.synchro}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'revue' && (
        <SectionCard chip="REVUE" title="Validation des fiches d'inspection" subtitle="Permet au superviseur de vérifier et valider les enregistrements des inspectrices">
          <DataTable
            columns={[
              { key: 'of', label: 'N° OF', render: (r) => <span className="mono" style={{ color: '#38BDF8', fontWeight: 700 }}>{r.numeroOF}</span> },
              { key: 'insp', label: 'Inspectrice', render: (r) => `${r.inspectrice} (${r.ligne})` },
              { key: 'date', label: 'Date', render: (r) => <span className="mono">{r.date}</span> },
              {
                key: 'res',
                label: 'Résultats',
                render: (r) => (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <StatusBadge variant="conforme" dot={false}>C: {r.conforme}</StatusBadge>
                    <StatusBadge variant="retouche" dot={false}>Ret: {r.retouche}</StatusBadge>
                    <StatusBadge variant="rejete" dot={false}>Rej: {r.rejete}</StatusBadge>
                  </div>
                ),
              },
              {
                key: 'val',
                label: 'Validation',
                render: (r) => (
                  <StatusBadge variant={r.statutValidation === 'Validé' ? 'conforme' : 'retouche'}>
                    {r.statutValidation}
                  </StatusBadge>
                ),
              },
              {
                key: 'act',
                label: 'Action',
                render: (r) => (
                  r.statutValidation === 'Validé' ? (
                    <span style={{ fontSize: 12, color: '#64748A' }}>Déjà validée</span>
                  ) : (
                    <Button variant="primary" size="sm" onClick={() => onValidateRecord(r.id)}>
                      <IconCheck size={15} /> Valider
                    </Button>
                  )
                ),
              },
            ]}
            rows={historyRecords}
          />
        </SectionCard>
      )}

      {tab === 'utilisateurs' && (
        <div className="grid-2">
          <SectionCard chip="COMPTES" title="Utilisateurs &amp; affectations" subtitle="Maquette conceptuelle">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {users.map((u) => (
                <div key={u.id} className="info-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className={`avatar-circle ${u.role === 'superviseur' ? 'lavender' : 'cyan'}`}>{u.initials}</span>
                    <div>
                      <div style={{ fontWeight: 600, color: '#fff' }}>{u.fullName} <span className="mono" style={{ color: '#7C8EA5', fontSize: 12 }}>({u.matricule})</span></div>
                      <div style={{ fontSize: 12, color: '#7C8EA5' }}>{u.roleLabel} · {u.assignedLine}</div>
                    </div>
                  </div>
                  <StatusBadge variant={u.role === 'superviseur' ? 'lavender' : 'cyan'} dot={false}>
                    {u.role === 'superviseur' ? 'Superviseur' : 'Inspectrice'}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard chip="DROITS" chipVariant="cyan" title="Matrice de permissions (conceptuelle)">
            <DataTable
              columns={[
                { key: 'cap', label: 'Capacité', render: (r) => <span style={{ color: '#E2E8F0' }}>{r.capability}</span> },
                { key: 'insp', label: 'Inspectrice', align: 'center', render: (r) => <StatusBadge variant={r.inspectrice ? 'conforme' : 'muted'} dot={false}>{r.inspectrice ? 'Oui' : 'Non'}</StatusBadge> },
                { key: 'sup', label: 'Superviseur', align: 'center', render: (r) => <StatusBadge variant="lavender" dot={false}>Oui</StatusBadge> },
              ]}
              rows={SUPERVISOR_PERMISSIONS}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'catalogue' && (
        <SectionCard
          chip="CATALOGUE"
          chipVariant="amber"
          title="Gestion du catalogue des défauts (préliminaire)"
          subtitle="Aucun code défaut officiel inventé — la nomenclature sera validée avant développement"
        >
          <DataTable
            columns={[
              { key: 'label', label: 'Libellé actuel (fiche papier)', render: (r) => <strong style={{ color: '#FFFFFF' }}>{r.label}</strong> },
              { key: 'cat', label: 'Famille indicative', render: (r) => <StatusBadge variant="muted" dot={false}>{r.category}</StatusBadge> },
              {
                key: 'status',
                label: 'Statut libellé',
                render: (r) => (
                  r.wordingToVerify ? (
                    <StatusBadge variant="retouche">À vérifier</StatusBadge>
                  ) : (
                    <StatusBadge variant="cyan" dot={false}>Préliminaire</StatusBadge>
                  )
                ),
              },
            ]}
            rows={defects}
          />
        </SectionCard>
      )}
    </>
  );
}
