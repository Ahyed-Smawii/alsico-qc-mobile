import React, { useState } from 'react';
import { KpiCard } from '../components/KpiCard';
import { SectionCard } from '../components/SectionCard';
import { LineChart } from '../components/LineChart';
import { DonutChart } from '../components/DonutChart';
import { BarChart } from '../components/BarChart';
import { DataTable } from '../components/DataTable';
import { FilterChip } from '../components/FilterChip';
import { StatusBadge } from '../components/StatusBadge';
import { IconCheckSquare, IconAlertTriangle, IconXCircle, IconLayers } from '../assets/Icons';
import {
  REPORTS_DAILY_TREND,
  REPORTS_OF_SUMMARIES,
  REPORTS_DEFECT_FREQUENCY,
} from '../mock-data/reportsData';

export function ReportsScreen() {
  const [period, setPeriod] = useState('7j');

  const columns = [
    {
      key: 'of',
      label: 'N° OF',
      render: (r) => <span className="mono" style={{ color: '#38BDF8', fontWeight: 700, whiteSpace: 'nowrap' }}>{r.numeroOF}</span>,
    },
    { key: 'ref', label: 'Référence', render: (r) => <span className="mono" style={{ whiteSpace: 'nowrap' }}>{r.ref}</span> },
    { key: 'controle', label: 'Contrôlé', render: (r) => <strong className="mono" style={{ color: '#fff' }}>{r.controle}</strong> },
    { key: 'conforme', label: 'Conforme', render: (r) => <span className="mono" style={{ color: '#22C55E' }}>{r.conforme}</span> },
    { key: 'retouche', label: 'Retouche', render: (r) => <span className="mono" style={{ color: '#E69E00' }}>{r.retouche}</span> },
    { key: 'rejete', label: 'Rejeté', render: (r) => <span className="mono" style={{ color: '#FF383B' }}>{r.rejete}</span> },
    { key: 'occ', label: 'Occ. défauts', render: (r) => <span className="mono" style={{ color: '#A78AF9' }}>{r.occurrences}</span> },
    {
      key: 'taux',
      label: 'Taux conforme',
      render: (r) => <StatusBadge variant="conforme" dot={false}>{r.tauxConforme}</StatusBadge>,
    },
  ];

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 7 — Rapports (maquette UI)</strong> · Les indicateurs définitifs seront confirmés avec l&apos;équipe qualité ALSICO.
        </span>
        <div className="chip-row">
          <FilterChip active={period === 'jour'} onClick={() => setPeriod('jour')}>Jour</FilterChip>
          <FilterChip active={period === '7j'} onClick={() => setPeriod('7j')}>7 jours</FilterChip>
          <FilterChip active={period === 'mois'} onClick={() => setPeriod('mois')}>Mois</FilterChip>
        </div>
      </div>

      <section className="kpi-grid">
        <KpiCard icon={<IconLayers size={21} />} iconTone="cyan" label="Pièces contrôlées (période)" value="539" valueTone="cyan" badge="4 OF" />
        <KpiCard icon={<IconCheckSquare size={21} />} iconTone="green" label="Conformes (1er passage)" value="496" valueTone="green" badge="92,0 %" badgeTone="conforme" />
        <KpiCard icon={<IconAlertTriangle size={21} />} iconTone="amber" label="Pièces non conformes" value="43" valueTone="amber" badge="39 ret. · 4 rej." badgeTone="retouche" />
        <KpiCard icon={<IconXCircle size={21} />} iconTone="lavender" label="Occurrences de défauts" value="59" valueTone="lavender" subText="Moy. 1,37 déf. / pièce NC" />
      </section>

      <div className="grid-asym">
        <SectionCard
          chip="TENDANCE"
          chipVariant="cyan"
          title="Taux de conformité journalier (%)"
          subtitle="Évolution sur les 7 derniers jours (données fictives)"
        >
          <LineChart data={REPORTS_DAILY_TREND} min={80} max={100} unit="%" color="#0EA5E8" highlightIndex={5} />
        </SectionCard>

        <SectionCard chip="SYNTHÈSE" title="Conformes vs Non-conformes">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, paddingTop: 10 }}>
            <DonutChart
              size={170}
              strokeWidth={16}
              segments={[
                { value: 496, color: '#22C55E' },
                { value: 39, color: '#E69E00' },
                { value: 4, color: '#FF383B' },
              ]}
              centerTitle="92%"
              centerSub="Conformes"
            />
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center', fontSize: 12.5 }}>
              <StatusBadge variant="conforme">496 Conformes</StatusBadge>
              <StatusBadge variant="retouche">39 Retouches</StatusBadge>
              <StatusBadge variant="rejete">4 Rejetés</StatusBadge>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: '1fr' }}>
        <SectionCard
          chip="FRÉQUENCE"
          chipVariant="amber"
          title="Distribution des défauts (occurrences)"
          subtitle="Basée sur la liste préliminaire papier"
        >
          <BarChart items={REPORTS_DEFECT_FREQUENCY} unit=" occ." />
        </SectionCard>

        <SectionCard chip="OF" title="Synthèse qualité par ordre de fabrication">
          <DataTable columns={columns} rows={REPORTS_OF_SUMMARIES} />
        </SectionCard>
      </div>
    </>
  );
}
