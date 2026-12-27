import React, { useMemo } from 'react';
import { IconArrowLeft } from '../components/QcIcons';
import { MODE_LABELS, OUTCOME_LABELS } from '../utils/inspection';
import { useStoredPhotoUrl } from '../hooks/useStoredPhotoUrl';

const OUTCOME_TEXT = {
  conforme: 'Conforme',
  retouche: 'Retouche',
  rejete: 'Rejeté',
};

function StoredPhoto({ photoId, sequence }) {
  const { status, url } = useStoredPhotoUrl(photoId);
  if (status === 'ready' && url) {
    return (
      <img
        className="qc-history-photo"
        src={url}
        alt={`Photo jointe — pièce n° ${sequence}`}
        data-testid="stored-photo"
      />
    );
  }
  if (status === 'error') {
    return <span className="qc-history-photo-error">Photo indisponible</span>;
  }
  return null;
}

export function HistoryView({ events, order, defects, onBack }) {
  const defectById = useMemo(() => {
    const map = {};
    defects.forEach((defect) => {
      map[defect.id] = defect;
    });
    return map;
  }, [defects]);

  return (
    <main className="qc-page">
      <div className="qc-page-head">
        <div>
          <div className="qc-eyebrow-order">HISTORIQUE DE LA SESSION</div>
          <h1 className="qc-page-title">{order.numeroOF} · {order.designation}</h1>
          <div className="qc-page-sub">
            {events.length} événement{events.length > 1 ? 's' : ''} enregistré{events.length > 1 ? 's' : ''} ·
            recontrôles conservés séparément des premiers contrôles
          </div>
        </div>
        <button type="button" className="qc-btn-cancel qc-btn-back" onClick={onBack}>
          <IconArrowLeft size={16} />
          <span>Retour à l&apos;inspection</span>
        </button>
      </div>

      <section className="qc-page-card qc-history-card" aria-label="Événements de la session">
        <div className="qc-history-row qc-history-head">
          <span>Heure</span>
          <span>Séquence</span>
          <span>Mode</span>
          <span>Décision</span>
          <span>Détail</span>
        </div>

        {events.length === 0 && (
          <div className="qc-history-empty">Aucun événement enregistré pour cette session.</div>
        )}

        {events.map((event) => {
          const labels = (event.defectIds || [])
            .map((id) => defectById[id]?.label || id)
            .join(', ');
          const details = [];
          if (labels) details.push(labels);
          if (event.comment) details.push(`Commentaire : ${event.comment}`);
          if (event.photoAttached) details.push('Photo jointe');

          return (
            <div key={event.id} className="qc-history-row">
              <span className="qc-history-time">{event.time}</span>
              <span className="qc-history-seq">N° {event.sequence}</span>
              <span className="qc-history-mode">{MODE_LABELS[event.mode]}</span>
              <span>
                <span className={`qc-outcome-badge ${event.outcome}`}>
                  {OUTCOME_TEXT[event.outcome] || OUTCOME_LABELS[event.outcome]}
                </span>
              </span>
              <span className="qc-history-detail">
                {event.photoId && <StoredPhoto photoId={event.photoId} sequence={event.sequence} />}
                <span>{details.join(' · ') || '—'}</span>
              </span>
            </div>
          );
        })}
      </section>
    </main>
  );
}
