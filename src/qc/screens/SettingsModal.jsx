import React, { useEffect, useRef, useState } from 'react';
import {
  IconAlertTriangle,
  IconCheck,
  IconRefresh,
  IconSettings as IconSettingsGlyph,
  IconVolume,
  IconVolumeOff,
  IconX,
} from '../../assets/Icons';
import { SOUND_LEVEL_LABELS, SOUND_LEVELS } from '../config/soundPreferences';
import { DEFAULT_WORKSTATION_CONFIG, SUPPORTED_LANGUAGES } from '../config/workstationConfig';
import { playTestSequence, stopSoundTest } from '../sound/soundFeedback';
import { useDialogFocus } from '../hooks/useDialogFocus';

const LEVEL_HINTS = {
  discreet: 'Recommandé en atelier',
  normal: 'Atmosphère bruyante',
};

export function SettingsModal({
  preferences,
  persistence = { status: 'idle' },
  onChangePreferences,
  onRetrySave,
  onClose,
  workstation = DEFAULT_WORKSTATION_CONFIG,
  workstationPersistence = { status: 'idle' },
  onSaveWorkstation,
}) {
  const dialogRef = useRef(null);
  const levelRefs = useRef({});
  const mountedRef = useRef(true);
  const testRunRef = useRef(0);
  const [testing, setTesting] = useState(false);
  const [workstationDraft, setWorkstationDraft] = useState({
    ligne: workstation.ligne || '',
    inspecteurRef: workstation.inspecteurRef || '',
    langue: workstation.langue || DEFAULT_WORKSTATION_CONFIG.langue,
  });

  useDialogFocus(dialogRef);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      testRunRef.current += 1;
      stopSoundTest();
    };
  }, []);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const { enabled, level } = preferences;
  const saving = persistence.status === 'saving';
  const saved = persistence.status === 'saved';
  const error = persistence.status === 'error' ? persistence.message : null;

  const handleToggle = () => {
    onChangePreferences({ ...preferences, enabled: !enabled });
  };

  const handleLevel = (nextLevel) => {
    if (nextLevel === level) return;
    onChangePreferences({ ...preferences, level: nextLevel });
  };

  const handleLevelKeyDown = (event) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const currentIndex = SOUND_LEVELS.indexOf(level);
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const nextLevel = SOUND_LEVELS[(currentIndex + step + SOUND_LEVELS.length) % SOUND_LEVELS.length];
    handleLevel(nextLevel);
    const node = levelRefs.current[nextLevel];
    if (node) node.focus({ preventScroll: true });
  };

  const handleTest = () => {
    if (!enabled || testing) return;
    testRunRef.current += 1;
    const runId = testRunRef.current;
    setTesting(true);
    playTestSequence().then(() => {
      if (mountedRef.current && testRunRef.current === runId) setTesting(false);
    });
  };

  const updateWorkstationDraft = (field) => (event) => {
    const { value } = event.target;
    setWorkstationDraft((previous) => ({ ...previous, [field]: value }));
  };

  const handleSaveWorkstation = () => {
    if (!onSaveWorkstation || workstationPersistence.status === 'saving') return;
    onSaveWorkstation(workstationDraft);
  };

  const handleClose = () => {
    if (testing) {
      testRunRef.current += 1;
      stopSoundTest();
      setTesting(false);
    }
    onClose();
  };

  return (
    <div
      className="qc-modal-backdrop qc-settings-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        className="qc-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-settings-title"
        data-testid="settings-modal"
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className="qc-modal-eyebrow qc-settings-eyebrow">
              <span>PRÉFÉRENCES DE L&apos;APPLICATION</span>
            </div>
            <h2 id="qc-settings-title" className="qc-modal-title">Paramètres</h2>
            <div className="qc-modal-sub">
              Réglages locaux de cette tablette, conservés après redémarrage.
            </div>
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={handleClose}
            aria-label="Fermer les paramètres"
          >
            <IconX size={19} />
          </button>
        </header>

        <div className="qc-settings-body">
          <section className="qc-settings-section" aria-labelledby="qc-sound-section-title">
            <div className="qc-settings-section-head">
              <span className={`qc-settings-icon ${enabled ? 'on' : 'off'}`} aria-hidden="true">
                {enabled ? <IconVolume size={20} /> : <IconVolumeOff size={20} />}
              </span>
              <div>
                <h3 id="qc-sound-section-title" className="qc-settings-section-title">
                  Retour sonore
                </h3>
                <p className="qc-settings-section-desc">
                  Un son court confirme uniquement les opérations enregistrées sur la tablette.
                  Les confirmations visuelles restent toujours affichées.
                </p>
              </div>
            </div>

            <div className="qc-setting-row">
              <div className="qc-setting-text">
                <div className="qc-setting-label" id="qc-sound-toggle-label">
                  {enabled ? 'Sons activés' : 'Sons désactivés'}
                </div>
                <div className="qc-setting-hint">
                  {enabled
                    ? 'Confirmation discrète après chaque enregistrement réussi.'
                    : 'Aucun son ne sera joué. Les confirmations visuelles restent actives.'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-labelledby="qc-sound-toggle-label"
                className={`qc-switch ${enabled ? 'on' : 'off'}`}
                onClick={handleToggle}
                data-testid="sound-toggle"
              >
                <span className="qc-switch-track" aria-hidden="true">
                  <span className="qc-switch-thumb" />
                </span>
              </button>
            </div>

            <div className="qc-setting-row qc-setting-row-level">
              <div className="qc-setting-text">
                <div className="qc-setting-label" id="qc-sound-level-label">Volume des sons</div>
                <div className="qc-setting-hint">
                  Choisissez le niveau le plus confortable pour la chaîne.
                </div>
              </div>
              <div
                className="qc-sound-levels"
                role="radiogroup"
                aria-labelledby="qc-sound-level-label"
                onKeyDown={handleLevelKeyDown}
              >
                {SOUND_LEVELS.map((levelId) => {
                  const selected = level === levelId;
                  return (
                    <button
                      key={levelId}
                      ref={(node) => {
                        levelRefs.current[levelId] = node;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      className={`qc-sound-level ${selected ? 'selected' : ''}`}
                      onClick={() => handleLevel(levelId)}
                      data-testid={`sound-level-${levelId}`}
                    >
                      <span className="qc-level-radio" aria-hidden="true">
                        {selected && <span className="qc-level-radio-dot" />}
                      </span>
                      <span className="qc-level-text">
                        <span className="qc-level-name">{SOUND_LEVEL_LABELS[levelId]}</span>
                        <span className="qc-level-hint">{LEVEL_HINTS[levelId]}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="qc-settings-test-row">
              <button
                type="button"
                className="qc-btn-test-sounds"
                onClick={handleTest}
                disabled={!enabled || testing}
                aria-busy={testing || undefined}
                data-testid="sound-test"
              >
                <IconVolume size={18} />
                <span>{testing ? 'Lecture des sons…' : 'Tester les sons'}</span>
              </button>
              <p className="qc-setting-hint qc-test-hint">
                {enabled
                  ? 'Joue les six sons dans l’ordre : conforme, retouche, rejeté, recontrôle, annuler, erreur.'
                  : 'Réactivez les sons pour lancer le test.'}
              </p>
            </div>
          </section>

          {error && (
            <div className="qc-save-alert qc-settings-alert" role="alert" data-testid="settings-error">
              <span className="qc-save-alert-icon" aria-hidden="true">
                <IconAlertTriangle size={17} />
              </span>
              <span className="qc-save-alert-text">{error}</span>
              {onRetrySave && (
                <button type="button" className="qc-btn-retry" onClick={onRetrySave}>
                  <IconRefresh size={15} />
                  <span>Réessayer</span>
                </button>
              )}
            </div>
          )}

          <section className="qc-settings-section qc-workstation-section" aria-labelledby="qc-workstation-section-title">
            <div className="qc-settings-section-head">
              <span className="qc-settings-icon on" aria-hidden="true">
                <IconSettingsGlyph size={20} />
              </span>
              <div>
                <h3 id="qc-workstation-section-title" className="qc-settings-section-title">
                  Poste de travail
                </h3>
                <p className="qc-settings-section-desc">
                  Configuration locale de cette tablette pour le pilote. Elle ne constitue pas un
                  compte utilisateur authentifié : aucune authentification sécurisée n&apos;est
                  encore configurée.
                </p>
              </div>
            </div>

            <div className="qc-workstation-grid">
              <label className="qc-field" htmlFor="qc-workstation-ligne">
                <span className="qc-field-label">Chaîne de production</span>
                <input
                  id="qc-workstation-ligne"
                  name="workstationLigne"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={80}
                  value={workstationDraft.ligne}
                  onChange={updateWorkstationDraft('ligne')}
                  disabled={workstationPersistence.status === 'saving'}
                  placeholder="Ex. Chaîne 01"
                  data-testid="workstation-ligne"
                />
              </label>
              <label className="qc-field" htmlFor="qc-workstation-inspecteur">
                <span className="qc-field-label">Matricule / référence inspecteur</span>
                <input
                  id="qc-workstation-inspecteur"
                  name="workstationInspecteurRef"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={80}
                  value={workstationDraft.inspecteurRef}
                  onChange={updateWorkstationDraft('inspecteurRef')}
                  disabled={workstationPersistence.status === 'saving'}
                  placeholder="Référence interne du poste"
                  data-testid="workstation-inspecteur"
                />
              </label>
              <label className="qc-field" htmlFor="qc-workstation-langue">
                <span className="qc-field-label">Langue de l&apos;application</span>
                <select
                  id="qc-workstation-langue"
                  name="workstationLangue"
                  className="qc-input qc-select"
                  value={workstationDraft.langue}
                  onChange={updateWorkstationDraft('langue')}
                  disabled={workstationPersistence.status === 'saving'}
                  data-testid="workstation-langue"
                >
                  {SUPPORTED_LANGUAGES.map((language) => (
                    <option key={language.id} value={language.id}>{language.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="qc-workstation-actions">
              <button
                type="button"
                className="qc-btn-validate qc-workstation-save"
                onClick={handleSaveWorkstation}
                disabled={workstationPersistence.status === 'saving'}
                aria-busy={workstationPersistence.status === 'saving' || undefined}
                data-testid="workstation-save"
              >
                <span>
                  {workstationPersistence.status === 'saving'
                    ? 'Enregistrement…'
                    : 'Enregistrer le poste de travail'}
                </span>
              </button>
              <span className="qc-workstation-status" role="status" aria-live="polite">
                {workstationPersistence.status === 'saved' ? (
                  <span className="qc-settings-saved">
                    <IconCheck size={15} />
                    <span>Poste de travail enregistré localement.</span>
                  </span>
                ) : workstationPersistence.status === 'saving' ? (
                  'Enregistrement…'
                ) : (
                  'Utilisé comme contexte de saisie des prochains ordres.'
                )}
              </span>
            </div>

            {workstationPersistence.status === 'error' && (
              <div className="qc-save-alert qc-workstation-alert" role="alert" data-testid="workstation-error">
                <span className="qc-save-alert-icon" aria-hidden="true">
                  <IconAlertTriangle size={17} />
                </span>
                <span className="qc-save-alert-text">{workstationPersistence.message}</span>
                <button
                  type="button"
                  className="qc-btn-retry"
                  onClick={handleSaveWorkstation}
                  data-testid="workstation-retry"
                >
                  <IconRefresh size={15} />
                  <span>Réessayer</span>
                </button>
              </div>
            )}
          </section>
        </div>

        <footer className="qc-modal-foot qc-settings-foot">
          <span className="qc-settings-foot-note" role="status" aria-live="polite">
            {saving ? (
              'Enregistrement…'
            ) : error ? (
              'Enregistrement impossible — réglage actif pour cette session.'
            ) : saved ? (
              <span className="qc-settings-saved">
                <IconCheck size={15} />
                <span>Préférences enregistrées localement.</span>
              </span>
            ) : (
              'Enregistré localement sur cet appareil.'
            )}
          </span>
          <button type="button" className="qc-btn-cancel qc-settings-close" onClick={handleClose}>
            Fermer
          </button>
        </footer>
      </div>
    </div>
  );
}
