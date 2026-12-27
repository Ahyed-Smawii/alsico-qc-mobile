function initialsFrom(reference) {
  if (!reference) return '—';
  const parts = reference.split(/[\s\-_.]+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function deriveWorkstationUser(config, order) {
  const reference = config && typeof config.inspecteurRef === 'string' ? config.inspecteurRef.trim() : '';
  const line = (order && order.ligne) || (config && typeof config.ligne === 'string' ? config.ligne.trim() : '');
  return {
    name: reference || 'Poste non configuré',
    initials: initialsFrom(reference),
    roleLine: line ? `Inspection · ${line}` : 'Poste de travail local',
    configured: Boolean(reference || line),
  };
}

export function describeLanguage(langue) {
  if (langue === 'fr') return 'Français';
  return langue || 'Français';
}
