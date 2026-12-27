import React, { useMemo, useState } from 'react';
import { IconAlertTriangle } from '../../assets/Icons';
import { IconCube } from './QcIcons';
import { GARMENT_CATALOGUE } from '../config/garmentCatalogue';
import { resolveGarmentId } from '../config/garmentAssignments';

/**
 * Controlled manual configuration of product reference → garment illustration.
 *
 * The official product reference/code (carried by the order) and the technical
 * drawing are two distinct pieces of information: this panel only *associates*
 * the local illustration with a reference already present on the tablet. No
 * ALSICO product reference is invented here, and an unknown reference stays
 * explicitly unassociated instead of silently falling back to a drawing.
 *
 * Collapsed by default so the orders list stays the primary content of the
 * screen; the header always states how many references are still unmapped.
 */
export function ProductReferencesPanel({
  orders = [],
  assignments = {},
  busy = false,
  onAssign,
  describeError,
}) {
  const [rowState, setRowState] = useState({});

  const references = useMemo(() => {
    const byReference = new Map();
    for (const order of orders) {
      const reference = (order && order.referenceProduit ? order.referenceProduit : '').trim();
      if (!reference) continue;
      const designation = (order && order.designation ? order.designation : '').trim();
      const entry = byReference.get(reference);
      if (!entry) {
        byReference.set(reference, { reference, designation });
      } else if (!entry.designation && designation) {
        entry.designation = designation;
      }
    }
    return Array.from(byReference.values()).map((entry) => ({
      ...entry,
      garmentId: resolveGarmentId(assignments, entry.reference) || '',
    }));
  }, [orders, assignments]);

  const unconfiguredCount = references.filter((entry) => !entry.garmentId).length;

  const handleChange = async (reference, garmentId) => {
    if (!onAssign) return;
    setRowState((previous) => ({ ...previous, [reference]: { status: 'saving' } }));
    try {
      await onAssign(reference, garmentId || null);
      setRowState((previous) => ({ ...previous, [reference]: { status: 'idle' } }));
    } catch (error) {
      setRowState((previous) => ({
        ...previous,
        [reference]: {
          status: 'error',
          message: describeError ? describeError(error) : 'Enregistrement impossible.',
        },
      }));
    }
  };

  const summary = references.length
    ? unconfiguredCount
      ? `${unconfiguredCount} référence${unconfiguredCount > 1 ? 's' : ''} sans illustration`
      : 'Toutes associées'
    : 'Aucune référence';

  return (
    <details className="qc-refs">
      <summary className="qc-refs-summary-row">
        <span className="qc-refs-title">Références produits &amp; illustrations</span>
        <span
          className={`qc-refs-summary ${references.length ? (unconfiguredCount ? 'warn' : 'ok') : 'idle'}`}
        >
          {summary}
        </span>
      </summary>

      <div className="qc-refs-body">
        <p className="qc-refs-sub">
          Associez chaque référence produit à un dessin technique local. La référence officielle et
          l’illustration restent deux informations distinctes : aucune référence ALSICO n’est
          inventée par l’application.
        </p>

        {references.length === 0 ? (
          <div className="qc-refs-empty">
            <span className="qc-refs-empty-icon" aria-hidden="true">
              <IconCube size={24} />
            </span>
            <div>
              <div className="qc-refs-empty-title">Aucune référence produit enregistrée</div>
              <p className="qc-refs-empty-text">
                Les références apparaissent ici dès qu’un ordre de fabrication existe sur cet
                appareil. Créez un ordre, puis associez chaque référence au dessin technique
                correspondant.
              </p>
            </div>
          </div>
        ) : (
          <ul className="qc-refs-list">
            {references.map((entry) => {
              const state = rowState[entry.reference] || {};
              const saving = state.status === 'saving';
              return (
                <li key={entry.reference} className="qc-refs-row">
                  <div className="qc-refs-id">
                    <span className="qc-refs-code">{entry.reference}</span>
                    <span className="qc-refs-designation">
                      {entry.designation || 'Désignation non renseignée'}
                    </span>
                  </div>

                  <span className={`qc-refs-status ${entry.garmentId ? 'ok' : 'warn'}`}>
                    {entry.garmentId ? 'Illustration associée' : 'Illustration non associée'}
                  </span>

                  <label className="qc-refs-field">
                    <span className="qc-field-label">Dessin technique</span>
                    <select
                      className="qc-input qc-select qc-refs-select"
                      value={entry.garmentId}
                      disabled={busy || saving}
                      aria-label={`Illustration du vêtement pour ${entry.reference}`}
                      onChange={(event) => handleChange(entry.reference, event.target.value)}
                    >
                      <option value="">Aucune — espace réservé</option>
                      {GARMENT_CATALOGUE.map((garment) => (
                        <option key={garment.id} value={garment.id}>
                          {garment.shortName}
                        </option>
                      ))}
                    </select>
                  </label>

                  {state.status === 'error' && (
                    <p className="qc-refs-error" role="alert">
                      <IconAlertTriangle size={14} aria-hidden="true" />
                      <span>{state.message}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
