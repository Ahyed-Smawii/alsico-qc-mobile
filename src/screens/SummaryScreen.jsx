import React, { useState } from 'react';
import { SectionCard } from '../components/SectionCard';
import { KpiCard } from '../components/KpiCard';
import { BarChart } from '../components/BarChart';
import { DonutChart } from '../components/DonutChart';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import {
  IconCheckSquare,
  IconAlertTriangle,
  IconXCircle,
  IconLayers,
  IconPlay,
  IconCheck,
} from '../assets/Icons';

export function SummaryScreen({
  activeOF,
  user,
  defects,
  sessionCounts,
  onContinue,
  onCloseSession,
}) {
  const [closedToast, setClosedToast] = useState(false);

  const fp = sessionCounts.firstPass;
  const ri = sessionCounts.reinspection;
  const totalFirstPass = fp.conforme + fp.retouche + fp.rejete;
  const totalReinsp = ri.conforme + ri.retouche + ri.rejete;
  const totalOccurrences = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);

  const defectItems = Object.entries(sessionCounts.defectOccurrences)
    .map(([id, count], idx) => {
      const def = defects.find((d) => d.id === id);
      const colors = ['#A78AF9', '#0EA5E8', '#E69E00', '#56B3E8', '#F67E26', '#CC79A7'];
      return {
        label: def ? def.label : id,
        count,
        color: colors[idx % colors.length],
      };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const handleClose = () => {
    setClosedToast(true);
    onCloseSession();
  };

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 5 — Synthèse de l&apos;inspection</strong> · Architecture inspirée de la fiche Work Order (Maintix.pdf page 6).
        </span>
        <StatusBadge variant={closedToast ? 'conforme' : 'retouche'}>
          {closedToast ? 'Session clôturée (maquette)' : 'Session en cours'}
        </StatusBadge>
      </div>

      {/* Header metadata block — Maintix Page 6 IDENT card */}
      <SectionCard
        chip="IDENT"
        chipVariant="cyan"
        title={`Session — ${activeOF.numeroOF}`}
        subtitle={activeOF.designation}
        action={<StatusBadge variant="cyan" dot={false}>Réf. {activeOF.referenceProduit}</StatusBadge>}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
          }}
        >
          <div>
            <div className="field-label">Ordre de fabrication</div>
            <div className="readonly-box mono">{activeOF.numeroOF}</div>
          </div>
          <div>
            <div className="field-label">Référence produit</div>
            <div className="readonly-box mono">{activeOF.referenceProduit}</div>
          </div>
          <div>
            <div className="field-label">Chaîne</div>
            <div className="readonly-box">{activeOF.ligne}</div>
          </div>
          <div>
            <div className="field-label">Inspectrice</div>
            <div className="readonly-box">{user.fullName} ({user.matricule})</div>
          </div>
          <div>
            <div className="field-label">Date</div>
            <div className="readonly-box mono">{activeOF.dateInspection}</div>
          </div>
        </div>
      </SectionCard>

      {/* 5 Distinct Summary Metrics */}
      <section className="kpi-grid-5">
        <KpiCard icon={<IconLayers size={20} />} iconTone="cyan" label="Total contrôlé (1er passage)" value={totalFirstPass} valueTone="cyan" subText={`+${totalReinsp} recontrôle(s)`} />
        <KpiCard icon={<IconCheckSquare size={20} />} iconTone="green" label="Conformes" value={fp.conforme} valueTone="green" subText={`+${ri.conforme} après retouche`} />
        <KpiCard icon={<IconAlertTriangle size={20} />} iconTone="amber" label="Retouches" value={fp.retouche} valueTone="amber" subText={`${ri.retouche} recontrôle(s) retouche`} />
        <KpiCard icon={<IconXCircle size={20} />} iconTone="red" label="Rejetés" value={fp.rejete} valueTone="red" subText={`+${ri.rejete} en recontrôle`} />
        <KpiCard icon={<IconAlertTriangle size={20} />} iconTone="lavender" label="Occurrences défauts" value={totalOccurrences} valueTone="lavender" subText="Distinct du nb de pièces" />
      </section>

      <div className="grid-asym-rev">
        <SectionCard chip="RÉSULTATS" title="Répartition des pièces (1er contrôle)">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: 16, flexWrap: 'wrap', padding: '12px 0' }}>
            <DonutChart
              size={172}
              strokeWidth={16}
              segments={[
                { value: fp.conforme, color: '#22C55E' },
                { value: fp.retouche, color: '#E69E00' },
                { value: fp.rejete, color: '#FF383B' },
              ]}
              centerTitle={`${totalFirstPass}`}
              centerSub="pièces"
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#22C55E' }} />
                <span>Conformes : <strong>{fp.conforme}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#E69E00' }} />
                <span>Retouches : <strong>{fp.retouche}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#FF383B' }} />
                <span>Rejetés : <strong>{fp.rejete}</strong></span>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 10,
              background: '#161F31',
              border: '1px solid #253046',
              fontSize: 12.5,
              color: '#94A3B8',
            }}
          >
            <strong style={{ color: '#C4B5FD' }}>Recontrôle après retouche :</strong>{' '}
            {ri.conforme} validée(s) conforme, {ri.retouche} renvoyée(s) en retouche, {ri.rejete} rejetée(s).
          </div>
        </SectionCard>

        <SectionCard
          chip="DÉFAUTS"
          chipVariant="amber"
          title="Répartition des occurrences de défauts"
          subtitle={`Total : ${totalOccurrences} occurrence(s) réparties sur ${fp.retouche + fp.rejete} pièce(s) non conforme(s) (1er passage)`}
        >
          {defectItems.length > 0 ? (
            <BarChart items={defectItems} unit=" occ." />
          ) : (
            <div style={{ color: '#64748A', fontSize: 13.5, padding: 16 }}>Aucun défaut enregistré dans cette session.</div>
          )}
        </SectionCard>
      </div>

      {/* Bottom Action Bar — Faithful to Maintix Page 6 footer */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
          padding: '16px 22px',
        }}
      >
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 11, color: '#7C8EA5', textTransform: 'uppercase' }}>Pièces en attente retouche</div>
            <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: '#E69E00' }}>{sessionCounts.reworkPending} pièce(s)</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#7C8EA5', textTransform: 'uppercase' }}>Statut synchro</div>
            <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: '#38BDF8' }}>Prêt (local)</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Button variant="secondary" size="lg" onClick={onContinue}>
            <IconPlay size={18} /> Continuer le contrôle
          </Button>
          <Button variant="primary" size="lg" onClick={handleClose}>
            <IconCheck size={18} /> Clôturer la session
          </Button>
        </div>
      </div>
    </>
  );
}
