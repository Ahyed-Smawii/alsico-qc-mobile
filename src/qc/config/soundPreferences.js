export const SOUND_PREFERENCES_KEY = 'soundPreferences';

export const SOUND_LEVELS = ['discreet', 'normal'];

export const DEFAULT_SOUND_PREFERENCES = Object.freeze({
  enabled: true,
  level: 'discreet',
});

export const SOUND_LEVEL_LABELS = Object.freeze({
  discreet: 'Discret',
  normal: 'Normal',
});

export function sanitizeSoundPreferences(value) {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SOUND_PREFERENCES };
  const enabled = typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_SOUND_PREFERENCES.enabled;
  const level = SOUND_LEVELS.includes(value.level) ? value.level : DEFAULT_SOUND_PREFERENCES.level;
  return { enabled, level };
}
