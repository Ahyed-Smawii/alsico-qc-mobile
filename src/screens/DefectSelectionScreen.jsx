import React, { useState } from 'react';
import { SectionCard } from '../components/SectionCard';
import { DefectSelectionView } from './InspectionScreen';
import { StatusBadge } from '../components/StatusBadge';

/**
 * Standalone Screen 4 preview so reviewers can inspect the defect selection screen directly.
 */
export function DefectSelectionScreen({ defects, onValidateAndRecord, onCancel }) {
  const [outcome, setOutcome] = useState('retouche');
  const [selectedIds, setSelectedIds] = useState(['def-points-casses', 'def-fil-non-coupe']);
  const [comment, setComment] = useState('');
  const [photoAttached, setPhotoAttached] = useState(false);

  const toggle = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <>
      <div className="proto-bar">
        <span>
          <strong>Écran 4 — Sélection des défauts (aperçu dédié)</strong> · Également accessible en fenêtre rapide depuis l&apos;écran de contrôle.
        </span>
        <StatusBadge variant="retouche" dot={false}>Multi-sélection active</StatusBadge>
      </div>

      <SectionCard
        chip="DÉFAUTS"
        chipVariant="amber"
        title="Qualification d'une pièce non conforme"
        subtitle="Sélectionnez un ou plusieurs défauts constatés sur le vêtement"
      >
        <DefectSelectionView
          defects={defects}
          outcome={outcome}
          selectedIds={selectedIds}
          onToggleDefect={toggle}
          comment={comment}
          onChangeComment={setComment}
          photoAttached={photoAttached}
          onTogglePhoto={() => setPhotoAttached((p) => !p)}
          showOutcomeSwitcher
          onChangeOutcome={setOutcome}
          onCancel={onCancel}
          onValidate={() => {
            onValidateAndRecord({ outcome, defectIds: selectedIds, comment, photoAttached });
          }}
        />
      </SectionCard>
    </>
  );
}
