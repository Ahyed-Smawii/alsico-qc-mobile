export const MODE_LABELS = {
  firstPass: '1er contrôle',
  reinspection: 'Recontrôle',
};

export const OUTCOME_LABELS = {
  conforme: 'conforme',
  retouche: 'retouche',
  rejete: 'rejeté',
};

export const EMPTY_DRAFT = {
  outcome: null,
  selectedIds: [],
  locationIds: [],
  zoneFilter: 'all',
  comment: '',
  photo: null,
};

export function addMinute(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h * 60 + m + 1) % (24 * 60);
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatClock(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function computeStats(counts, occurrences) {
  const controlled = counts.conforme + counts.retouche + counts.rejete;
  const defectivePieces = counts.retouche + counts.rejete;
  const totalOccurrences = Object.values(occurrences || {}).reduce((sum, value) => sum + value, 0);
  const conformity = controlled > 0 ? (counts.conforme / controlled) * 100 : null;
  return { controlled, defectivePieces, totalOccurrences, conformity };
}

export function formatEventSentence(event) {
  const outcome = OUTCOME_LABELS[event.outcome] || event.outcome;
  const mode = MODE_LABELS[event.mode] || event.mode;
  const defectCount = event.defectIds ? event.defectIds.length : 0;
  const defectPart =
    event.outcome !== 'conforme' && defectCount > 0
      ? ` (${defectCount} défaut${defectCount > 1 ? 's' : ''})`
      : '';
  return {
    prefix: `pièce de session n° ${event.sequence} — `,
    outcome: `${outcome}${defectPart}`,
    suffix: `, ${event.time} · ${mode}`,
  };
}

export function createEmptySessionState({ clock } = {}) {
  return {
    current: {
      clock: clock || formatClock(new Date()),
      sessionCount: 0,
      counts: {
        firstPass: { conforme: 0, retouche: 0, rejete: 0 },
        reinspection: { conforme: 0, retouche: 0, rejete: 0 },
      },
      occurrences: {
        firstPass: {},
        reinspection: {},
      },
      events: [],
      lastAction: null,
    },
    past: [],
  };
}

/**
 * Pure state transition: records one inspection event and returns the next immutable state.
 * Demo sessions advance a synthetic clock; real sessions pass the device time in `payload.time`.
 */
export function applyAction(current, payload) {
  const {
    mode,
    outcome,
    defectIds = [],
    locationIds = [],
    comment = '',
    photoAttached = false,
    photoId = null,
    actionId = null,
    eventId = null,
    time = null,
  } = payload;
  const sequence = current.sessionCount + 1;
  const eventTime = time || current.clock;
  const nextClock = time || addMinute(current.clock);

  const event = {
    id: eventId || `ev-${sequence}`,
    actionId: actionId || undefined,
    sequence,
    time: eventTime,
    mode,
    outcome,
    defectIds,
    locationIds,
    comment,
    photoAttached,
    photoId,
  };

  const counts = {
    ...current.counts,
    [mode]: {
      ...current.counts[mode],
      [outcome]: current.counts[mode][outcome] + 1,
    },
  };

  const occurrences = {
    ...current.occurrences,
    [mode]: { ...current.occurrences[mode] },
  };
  if (outcome !== 'conforme') {
    defectIds.forEach((id) => {
      occurrences[mode][id] = (occurrences[mode][id] || 0) + 1;
    });
  }

  return {
    clock: nextClock,
    sessionCount: sequence,
    counts,
    occurrences,
    events: [event, ...current.events],
    lastAction: event,
  };
}
