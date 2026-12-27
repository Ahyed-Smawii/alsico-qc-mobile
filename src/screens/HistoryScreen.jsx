import React, { useState } from 'react';
import { SectionCard } from '../components/SectionCard';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { FilterChip } from '../components/FilterChip';
import { Modal } from '../components/Modal';
import { IconEdit, IconHistory } from '../assets/Icons';

export function HistoryScreen({ records, user, onSaveCorrection }) {
  const [syncFilter, setSyncFilter] = useState('tous');
  const [editingRecord, setEditingRecord] = useState(null);
  const [auditRecord, setAuditRecord] = useState(null);

  const [editConforme, setEditConforme] = useState(0);
  const [editRetouche, setEditRetouche] = useState(0);
  const [editRejete, setEditRejete] = useState(0);
  const [editMotif, setEditMotif] = useState('');

  const filtered = records.filter((r) => {
    if (syncFilter === 'synchro') return r.statutSynchro === 'Synchronisé';
    if (syncFilter === 'attente') return r.statutSynchro !== 'Synchronisé';
    return true;
  });

  const openEdit = (rec) => {
    setEditingRecord(rec);
    setEditConforme(rec.conforme);
    setEditRetouche(rec.retouche);
    setEditRejete(rec.rejete);
    setEditMotif('');
  };

  const handleConfirmEdit = () => {
    if (!editingRecord || !editMotif.trim()) return;
    onSaveCorrection(editingRecord.id, {
      conforme: Number(editConforme),
      retouche: Number(editRetouche),
      rejete: Number(editRejete),
      motif: editMotif.trim(),
      auteur: `${user.fullName} (${user.matricule})`,
    });
    setEditingRecord(null);
  };

  const columns = [
    {
      key: 'date',
      label: 'Date',
      render: (r) => (
        <div>
          <div className="mono" style={{ color: '#FFFFFF', fontWeight: 600 }}>{r.date}</div>
          <div className="mono" style={{ fontSize: 11.5, color: '#64748A' }}>{r.heure}</div>
        </div>
      ),
    },
    {
      key: 'of',
      label: 'N° OF & Référence',
      render: (r) => (
        <div>
          <div className="mono" style={{ color: '#38BDF8', fontWeight: 700 }}>{r.numeroOF}</div>
          <div className="mono" style={{ fontSize: 11.5, color: '#94A3B8' }}>{r.referenceProduit}</div>
        </div>
      ),
    },
    {
      key: 'qte',
      label: 'Qté contrôlée',
      render: (r) => <strong className="mono" style={{ color: '#FFFFFF' }}>{r.quantiteControlee} pcs</strong>,
    },
    {
      key: 'results',
      label: 'Résultats qualité',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <StatusBadge variant="conforme" dot={false}>C: {r.conforme}</StatusBadge>
          <StatusBadge variant="retouche" dot={false}>Ret: {r.retouche}</StatusBadge>
          <StatusBadge variant="rejete" dot={false}>Rej: {r.rejete}</StatusBadge>
          <StatusBadge variant="lavender" dot={false}>{r.occurrencesDefauts} occ.</StatusBadge>
        </div>
      ),
    },
    {
      key: 'synchro',
      label: 'Synchronisation',
      render: (r) => (
        <StatusBadge variant={r.statutSynchro === 'Synchronisé' ? 'conforme' : 'retouche'}>
          {r.statutSynchro}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
            <IconEdit size={15} /> Corriger
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAuditRecord(r)}>
            <IconHistory size={15} /> Journal ({r.corrections.length})
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 6 — Historique &amp; traçabilité des corrections</strong> · Aucune modification n&apos;écrase silencieusement les données initiales.
        </span>
      </div>

      <div className="chip-row">
        <FilterChip tab active={syncFilter === 'tous'} onClick={() => setSyncFilter('tous')}>
          Toutes ({records.length})
        </FilterChip>
        <FilterChip tab active={syncFilter === 'synchro'} onClick={() => setSyncFilter('synchro')}>
          Synchronisées
        </FilterChip>
        <FilterChip tab active={syncFilter === 'attente'} onClick={() => setSyncFilter('attente')}>
          En attente
        </FilterChip>
      </div>

      <SectionCard
        chip="HISTORIQUE"
        title="Mes sessions d'inspection précédentes"
        subtitle={`${user.fullName} · ${user.assignedLine}`}
      >
        <DataTable columns={columns} rows={filtered} />
      </SectionCard>

      {/* Recent Correction Trail preview */}
      <SectionCard
        chip="AUDIT"
        chipVariant="amber"
        title="Dernières corrections enregistrées"
        subtitle="Chaque correction conserve l'ancienne valeur, la nouvelle valeur, l'auteur et le motif"
      >
        {records.every((r) => r.corrections.length === 0) ? (
          <div style={{ color: '#64748A', fontSize: 13 }}>Aucune correction enregistrée.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {records
              .flatMap((r) => r.corrections.map((c) => ({ ...c, numeroOF: r.numeroOF })))
              .map((c) => (
                <div key={c.id} className="accent-card retouche">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontWeight: 700, color: '#FFFFFF' }}>{c.numeroOF}</span>
                      <StatusBadge variant="retouche" dot={false}>{c.champ}</StatusBadge>
                    </div>
                    <span className="mono" style={{ fontSize: 12, color: '#7C8EA5' }}>{c.date}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#CBD5E1', marginBottom: 4 }}>
                    <span style={{ color: '#94A3B8' }}>Avant :</span> {c.ancienneValeur}
                    {'  →  '}
                    <span style={{ color: '#22C55E', fontWeight: 600 }}>Après :</span> {c.nouvelleValeur}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#94A3B8' }}>
                    <strong>Motif :</strong> {c.motif} · <span>Par {c.auteur}</span>
                  </div>
                </div>
              ))}
          </div>
        )}
      </SectionCard>

      {/* Edit / Correction Modal */}
      <Modal
        open={!!editingRecord}
        onClose={() => setEditingRecord(null)}
        title={editingRecord ? `Corriger la fiche ${editingRecord.numeroOF}` : ''}
        subtitle="La correction sera ajoutée au journal d'audit sans supprimer l'historique initial."
        footer={
          <>
            <Button variant="outline" onClick={() => setEditingRecord(null)}>Annuler</Button>
            <Button variant="retouche" disabled={!editMotif.trim()} onClick={handleConfirmEdit}>
              Enregistrer la correction
            </Button>
          </>
        }
      >
        {editingRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              <div>
                <label className="field-label" htmlFor="edit-c">Conformes</label>
                <input id="edit-c" type="number" min="0" className="input-box mono" value={editConforme} onChange={(e) => setEditConforme(e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-r">Retouches</label>
                <input id="edit-r" type="number" min="0" className="input-box mono" value={editRetouche} onChange={(e) => setEditRetouche(e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="edit-j">Rejetés</label>
                <input id="edit-j" type="number" min="0" className="input-box mono" value={editRejete} onChange={(e) => setEditRejete(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="edit-motif">Motif de la correction (obligatoire)</label>
              <textarea
                id="edit-motif"
                className="textarea-box"
                value={editMotif}
                onChange={(e) => setEditMotif(e.target.value)}
                placeholder="Ex. Pièce recomptée après retour atelier retouche..."
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Audit History Modal */}
      <Modal
        open={!!auditRecord}
        onClose={() => setAuditRecord(null)}
        title={auditRecord ? `Journal des corrections — ${auditRecord.numeroOF}` : ''}
        subtitle="Traçabilité complète des modifications de la fiche"
        footer={<Button variant="outline" onClick={() => setAuditRecord(null)}>Fermer</Button>}
      >
        {auditRecord && (
          auditRecord.corrections.length === 0 ? (
            <div style={{ color: '#94A3B8', fontSize: 13.5 }}>
              Aucune modification effectuée sur cette fiche. Valeurs originales intactes.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {auditRecord.corrections.map((c) => (
                <div key={c.id} className="accent-card retouche">
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 4 }}>{c.date} · {c.auteur}</div>
                  <div style={{ fontSize: 13.5, color: '#FFFFFF', marginBottom: 4 }}>
                    {c.ancienneValeur} → <strong>{c.nouvelleValeur}</strong>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#CBD5E1' }}>Motif : {c.motif}</div>
                </div>
              ))}
            </div>
          )
        )}
      </Modal>
    </>
  );
}
