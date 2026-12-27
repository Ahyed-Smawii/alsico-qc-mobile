import React, { useState } from 'react';
import { KpiCard } from '../components/KpiCard';
import { DonutChart } from '../components/DonutChart';
import { SectionCard } from '../components/SectionCard';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import {
  IconCheckSquare,
  IconAlertTriangle,
  IconXCircle,
  IconLayers,
  IconPlay,
  IconSwap,
  IconUser,
} from '../assets/Icons';

export function DashboardScreen({
  user,
  activeOF,
  allOFs,
  onSelectOF,
  sessionCounts,
  onStartInspection,
  onNavigate,
}) {
  const [showOrderModal, setShowOrderModal] = useState(false);

  const fp = sessionCounts.firstPass;
  const totalControlled = fp.conforme + fp.retouche + fp.rejete;
  const totalDefectOccurrences = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);
  const conformPct = totalControlled > 0 ? Math.round((fp.conforme / totalControlled) * 100) : 0;
  const targetQty = activeOF.quantiteProduction;
  const progressPct = targetQty ? Math.round((totalControlled / targetQty) * 100) : 0;

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 2 — Tableau de bord / OF Actif</strong> · Données fictives (intégration Divatex prévue ultérieurement).
        </span>
        <StatusBadge variant="cyan" dot={false}>Source : {activeOF.sourceDonnees}</StatusBadge>
      </div>

      {/* KPI Row preserving Maintix.pdf 4-card header rhythm */}
      <section className="kpi-grid">
        <KpiCard
          icon={<IconCheckSquare size={22} />}
          iconTone="green"
          label="Taux conforme (1er contrôle)"
          value={`${fp.conforme} pcs`}
          valueTone="green"
          badge={`${conformPct} %`}
          badgeTone="conforme"
          ring={
            <DonutChart
              size={76}
              strokeWidth={7}
              segments={[
                { value: fp.conforme, color: '#22C55E' },
                { value: fp.retouche, color: '#E69E00' },
                { value: fp.rejete, color: '#FF383B' },
              ]}
              centerTitle={`${conformPct}%`}
            />
          }
        />

        <KpiCard
          icon={<IconAlertTriangle size={22} />}
          iconTone="amber"
          label="Pièces non conformes"
          value={`${fp.retouche + fp.rejete} pcs`}
          valueTone="amber"
          badge={`${fp.retouche} ret. · ${fp.rejete} rej.`}
          badgeTone="retouche"
          ring={
            <DonutChart
              size={76}
              strokeWidth={7}
              segments={[
                { value: fp.retouche, color: '#E69E00' },
                { value: fp.rejete, color: '#FF383B' },
              ]}
              centerTitle={`${fp.retouche + fp.rejete}`}
              centerSub="pièces"
            />
          }
        />

        <KpiCard
          icon={<IconLayers size={22} />}
          iconTone="cyan"
          label={targetQty ? 'Avancement OF actif' : 'Pièces contrôlées (OF)'}
          value={targetQty ? `${totalControlled} / ${targetQty}` : `${totalControlled} pcs`}
          progress={targetQty ? { pct: progressPct } : null}
          subText={targetQty ? `${Math.max(0, targetQty - totalControlled)} restantes` : 'Qté lancée non reçue'}
        />

        <KpiCard
          icon={<IconXCircle size={22} />}
          iconTone="lavender"
          label="Occurrences de défauts"
          value={`${totalDefectOccurrences}`}
          valueTone="lavender"
          badge={`${sessionCounts.reworkPending} à recontrôler`}
          badgeTone="lavender"
          subText="Distinct du nb de pièces"
        />
      </section>

      {/* Active Production Order Card (Maintix Page 6 IDENT style) */}
      <SectionCard
        chip="OF ACTIF"
        chipVariant="cyan"
        title={activeOF.numeroOF}
        subtitle={`${activeOF.designation}`}
        action={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={() => setShowOrderModal(true)}>
              <IconSwap size={18} /> Changer d&apos;OF planifié
            </Button>
            <Button variant="primary" size="lg" onClick={onStartInspection}>
              <IconPlay size={18} /> {totalControlled > 0 ? 'Reprendre le contrôle' : 'Démarrer le contrôle'}
            </Button>
          </div>
        }
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 14,
          }}
        >
          <div>
            <div className="field-label">Inspectrice</div>
            <div className="readonly-box" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <IconUser size={16} />
              <span>{user.fullName} ({user.matricule})</span>
            </div>
          </div>
          <div>
            <div className="field-label">Chaîne assignée</div>
            <div className="readonly-box">{activeOF.ligne}</div>
          </div>
          <div>
            <div className="field-label">Référence produit</div>
            <div className="readonly-box mono">{activeOF.referenceProduit}</div>
          </div>
          <div>
            <div className="field-label">Date d&apos;inspection</div>
            <div className="readonly-box mono">{activeOF.dateInspection}</div>
          </div>
          <div>
            <div className="field-label">Matricule opératrice (si dispo.)</div>
            <div className="readonly-box" style={{ color: activeOF.matriculeOperatrice ? '#F0F4F9' : '#64748A' }}>
              {activeOF.matriculeOperatrice || 'Non renseigné'}
            </div>
          </div>
          <div>
            <div className="field-label">Quantité de production (si dispo.)</div>
            <div className="readonly-box mono" style={{ color: activeOF.quantiteProduction ? '#F0F4F9' : '#64748A' }}>
              {activeOF.quantiteProduction ? `${activeOF.quantiteProduction} pièces` : 'Non disponible (Divatex)'}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Bottom Asymmetric Row (Maintix Page 1 rhythm) */}
      <div className="grid-asym">
        <SectionCard
          chip="PLANIFIÉS"
          title="Autres ordres de fabrication sur la chaîne"
          subtitle="Sélectionnez un OF lors d'un changement de production"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {allOFs.map((of) => {
              const isCurrent = of.id === activeOF.id;
              return (
                <div
                  key={of.id}
                  className={`accent-card ${isCurrent ? 'conforme' : 'lavender'}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <strong className="mono" style={{ fontSize: 15, color: '#FFFFFF' }}>{of.numeroOF}</strong>
                      <StatusBadge variant={isCurrent ? 'conforme' : 'muted'}>
                        {isCurrent ? 'OF Actif' : of.statut}
                      </StatusBadge>
                    </div>
                    <div style={{ fontSize: 13.5, color: '#94A3B8', marginTop: 4 }}>
                      <span className="mono" style={{ color: '#CBD5E1' }}>{of.referenceProduit}</span> · {of.designation}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748A', marginTop: 4 }}>
                      Date : {of.dateInspection} · Qté : {of.quantiteProduction ? `${of.quantiteProduction} pcs` : 'À confirmer'}
                    </div>
                  </div>
                  {isCurrent ? (
                    <Button variant="primary" size="sm" onClick={onStartInspection}>
                      Ouvrir le contrôle
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => onSelectOF(of)}>
                      Basculer sur cet OF
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          chip="RECONTRÔLE"
          chipVariant="amber"
          title="Raccourcis rapides"
          subtitle="Accès direct à la session en cours"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="info-row">
              <div className="info-row-icon" style={{ background: 'rgba(167,138,249,0.2)', color: '#C4B5FD' }}>
                <IconLayers size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: 13.5 }}>Pièces en attente de recontrôle</div>
                <div style={{ fontSize: 12, color: '#7C8EA5' }}>Retournées à la ligne pour retouche</div>
              </div>
              <strong className="mono" style={{ fontSize: 18, color: '#A78AF9' }}>
                {sessionCounts.reworkPending}
              </strong>
            </div>

            <div className="info-row">
              <div className="info-row-icon" style={{ background: 'rgba(34,197,94,0.18)', color: '#22C55E' }}>
                <IconCheckSquare size={18} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: '#FFFFFF', fontSize: 13.5 }}>Recontrôles validés conformes</div>
                <div style={{ fontSize: 12, color: '#7C8EA5' }}>Distingués du 1er contrôle</div>
              </div>
              <strong className="mono" style={{ fontSize: 18, color: '#22C55E' }}>
                {sessionCounts.reinspection.conforme}
              </strong>
            </div>

            <Button variant="secondary" onClick={() => onNavigate('summary')} style={{ marginTop: 6 }}>
              Voir la synthèse de la session
            </Button>
            <Button variant="outline" onClick={() => onNavigate('history')}>
              Consulter l&apos;historique
            </Button>
          </div>
        </SectionCard>
      </div>

      <Modal
        open={showOrderModal}
        onClose={() => setShowOrderModal(false)}
        title="Changer d'ordre de fabrication"
        subtitle="Sélectionnez le nouvel OF planifié sur votre chaîne (données fictives Divatex)"
        footer={
          <Button variant="outline" onClick={() => setShowOrderModal(false)}>Fermer</Button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {allOFs.map((of) => {
            const active = of.id === activeOF.id;
            return (
              <button
                key={of.id}
                type="button"
                className={`defect-tile ${active ? 'selected retouche' : ''}`}
                style={{ justifyContent: 'space-between', borderColor: active ? '#0EA5E8' : undefined, background: active ? 'rgba(14,165,232,0.12)' : undefined }}
                onClick={() => {
                  onSelectOF(of);
                  setShowOrderModal(false);
                }}
              >
                <div>
                  <div className="defect-tile-label mono">{of.numeroOF} — {of.referenceProduit}</div>
                  <div style={{ fontSize: 12.5, color: '#94A3B8', marginTop: 3 }}>{of.designation}</div>
                </div>
                <StatusBadge variant={active ? 'cyan' : 'muted'}>{active ? 'Sélectionné' : of.statut}</StatusBadge>
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
