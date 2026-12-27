export const WORKSTATION_CONFIG_KEY = 'workstationConfig';

export const SUPPORTED_LANGUAGES = Object.freeze([
  { id: 'fr', label: 'Français' },
]);

export const DEFAULT_WORKSTATION_CONFIG = Object.freeze({
  ligne: '',
  inspecteurRef: '',
  langue: 'fr',
});

export function sanitizeWorkstationConfig(value) {
  if (!value || typeof value !== 'object') return { ...DEFAULT_WORKSTATION_CONFIG };
  const ligne = typeof value.ligne === 'string' ? value.ligne.trim().slice(0, 80) : '';
  const inspecteurRef =
    typeof value.inspecteurRef === 'string' ? value.inspecteurRef.trim().slice(0, 80) : '';
  const langue = SUPPORTED_LANGUAGES.some((item) => item.id === value.langue)
    ? value.langue
    : DEFAULT_WORKSTATION_CONFIG.langue;
  return { ligne, inspecteurRef, langue };
}
