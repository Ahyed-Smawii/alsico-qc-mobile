import conformeUrl from '../assets/sounds/conforme.wav';
import retoucheUrl from '../assets/sounds/retouche.wav';
import rejeteUrl from '../assets/sounds/rejete.wav';
import recontroleUrl from '../assets/sounds/recontrole.wav';
import annulerUrl from '../assets/sounds/annuler.wav';
import erreurUrl from '../assets/sounds/erreur.wav';
import {
  DEFAULT_SOUND_PREFERENCES,
  sanitizeSoundPreferences,
} from '../config/soundPreferences.js';

export const SOUND_CUES = Object.freeze({
  conforme: conformeUrl,
  retouche: retoucheUrl,
  rejete: rejeteUrl,
  recontrole: recontroleUrl,
  annuler: annulerUrl,
  erreur: erreurUrl,
});

export const SOUND_TEST_ORDER = ['conforme', 'retouche', 'rejete', 'recontrole', 'annuler', 'erreur'];
export const SOUND_TEST_GAP_MS = 360;

const LEVEL_VOLUMES = {
  discreet: 0.32,
  normal: 0.68,
};

const MAX_TOKENS = 200;

let preferences = { ...DEFAULT_SOUND_PREFERENCES };
let players = null;
let playedTokens = new Set();
let tokenOrder = [];
let testTimers = [];
let testRunId = 0;
let testResolve = null;

function ensurePlayers() {
  if (players) return players;
  if (typeof Audio === 'undefined') return null;
  players = new Map();
  for (const [cue, url] of Object.entries(SOUND_CUES)) {
    const audio = new Audio(url);
    audio.preload = 'auto';
    players.set(cue, audio);
  }
  return players;
}

export function preloadSounds() {
  try {
    ensurePlayers();
  } catch {
    /* Audio indisponible : les confirmations visuelles restent actives. */
  }
}

export function applySoundPreferences(input) {
  preferences = sanitizeSoundPreferences(input);
  if (!preferences.enabled) {
    stopSoundTest();
    stopAllSounds();
  }
  return preferences;
}

export function getSoundPreferences() {
  return { ...preferences };
}

function stopAllSounds() {
  if (!players) return;
  for (const audio of players.values()) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      /* ignore */
    }
  }
}

function rememberToken(token) {
  playedTokens.add(token);
  tokenOrder.push(token);
  while (tokenOrder.length > MAX_TOKENS) {
    const oldest = tokenOrder.shift();
    playedTokens.delete(oldest);
  }
}

export function cueForRecord({ outcome, mode } = {}) {
  if (mode === 'reinspection') return 'recontrole';
  if (outcome === 'conforme' || outcome === 'retouche' || outcome === 'rejete') return outcome;
  return null;
}

export function playCue(cue, { token = null, bypassDedupe = false } = {}) {
  if (!cue || !SOUND_CUES[cue]) return false;
  if (!preferences.enabled) return false;
  if (token && !bypassDedupe) {
    if (playedTokens.has(token)) return false;
    rememberToken(token);
  }
  try {
    const activePlayers = ensurePlayers();
    if (!activePlayers) return false;
    const audio = activePlayers.get(cue);
    if (!audio) return false;
    audio.pause();
    audio.currentTime = 0;
    audio.volume = LEVEL_VOLUMES[preferences.level] ?? LEVEL_VOLUMES.discreet;
    const playback = audio.play();
    if (playback && typeof playback.catch === 'function') {
      playback.catch(() => {
        /* Lecture refusée par la politique média : aucun impact sur l'enregistrement. */
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function playRecordCue(result, { outcome, mode } = {}) {
  const cue = cueForRecord({ outcome, mode });
  const event = result && result.event;
  const token = event && event.id ? `record:${event.id}` : null;
  return playCue(cue, { token });
}

export function playUndoCue(result, { requestId = null } = {}) {
  const token = result && result.undoneEventId
    ? `undo:${result.undoneEventId}`
    : requestId
      ? `undo:${requestId}`
      : null;
  return playCue('annuler', { token });
}

export function playErrorCue() {
  return playCue('erreur');
}

export function stopSoundTest() {
  testRunId += 1;
  for (const timer of testTimers) clearTimeout(timer);
  testTimers = [];
  if (testResolve) {
    const resolve = testResolve;
    testResolve = null;
    resolve(false);
  }
}

export function playTestSequence() {
  stopSoundTest();
  if (!preferences.enabled) return Promise.resolve(false);
  const runId = testRunId;
  return new Promise((resolve) => {
    testResolve = resolve;
    testTimers = SOUND_TEST_ORDER.map((cue, index) =>
      setTimeout(() => {
        if (runId !== testRunId || !preferences.enabled) return;
        playCue(cue, { bypassDedupe: true });
        if (index === SOUND_TEST_ORDER.length - 1) {
          testTimers = [];
          testResolve = null;
          resolve(true);
        }
      }, index * SOUND_TEST_GAP_MS),
    );
  });
}
