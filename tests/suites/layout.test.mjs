import assert from 'node:assert/strict';
import { launchBrowser } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  gotoApp,
  getLayoutMetrics,
  click,
  clickConforme,
  clickValidate,
  clickConfirmReject,
  clickHistoryLink,
  clickBack,
  clickNavTab,
  waitForHistory,
  waitForModalError,
  waitForWorkspaceError,
  armStorageFailure,
  disarmStorageFailure,
  attachPhoto,
  setComment,
  waitAppReady,
  selectGarment,
  waitForGarment,
  getGarmentState,
  clickRetouche,
  clickRejete,
  clickDefectCard,
  waitForModalGone,
} from '../lib/app.mjs';

const VIEWPORTS = [
  { width: 1280, height: 800, label: '1280×800' },
  { width: 1024, height: 768, label: '1024×768' },
  { width: 800, height: 1280, label: '800×1280' },
];

const FONT_ALLOWLIST = ['.qc-brand-sub', '.qc-mode-chip'];

function assertInside(viewport, rect, label) {
  assert.ok(rect, `${label} : élément introuvable`);
  assert.ok(rect.x >= 0, `${label} : déborde à gauche (${rect.x})`);
  assert.ok(rect.y >= 0, `${label} : déborde en haut (${rect.y})`);
  assert.ok(rect.right <= viewport.width + 1, `${label} : déborde à droite (${rect.right} > ${viewport.width})`);
  assert.ok(rect.bottom <= viewport.height + 1, `${label} : déborde en bas (${rect.bottom} > ${viewport.height})`);
}

async function assertNoOverflow(page, label) {
  const metrics = await getLayoutMetrics(page);
  assert.ok(
    metrics.overflowX <= 0,
    `${label} : débordement horizontal (${metrics.overflowX}px) — ${JSON.stringify(metrics)}`,
  );
  assert.ok(
    metrics.overflowY <= 0,
    `${label} : débordement vertical (${metrics.overflowY}px) — ${JSON.stringify(metrics)}`,
  );
  return metrics;
}

async function getRect(page, selector) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), bottom: Math.round(box.bottom), right: Math.round(box.right), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
  })()`);
}

async function getHeights(page, selectors) {
  return page.evaluate(`(() => {
    const out = {};
    for (const selector of ${JSON.stringify(selectors)}) {
      const el = document.querySelector(selector);
      out[selector] = el ? Math.round(el.getBoundingClientRect().height) : null;
    }
    return out;
  })()`);
}

async function assertTargets(page, selectors, minHeight, label) {
  const heights = await getHeights(page, selectors);
  for (const selector of selectors) {
    const height = heights[selector];
    assert.ok(height !== null, `${label} : contrôle introuvable ${selector}`);
    assert.ok(
      height >= minHeight,
      `${label} : cible tactile trop petite ${selector} (${height}px < ${minHeight}px)`,
    );
  }
}

async function getFontIssues(page, label) {
  const issues = await page.evaluate(`(() => {
    const allowed = ${JSON.stringify(FONT_ALLOWLIST)};
    const issues = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      if (!text) continue;
      const el = walker.currentNode.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      if (allowed.some((selector) => el.closest(selector))) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const size = parseFloat(style.fontSize);
      if (size >= 11.4) continue;
      issues.push({ className: String(el.className), tag: el.tagName, size, text: text.slice(0, 36) });
    }
    return issues;
  })()`);
  assert.deepEqual(issues, [], `${label} : textes trop petits détectés`);
}

async function auditDecisionComposition(page, base, viewport) {
  const label = `Hiérarchie de décision ${viewport.label}`;
  await gotoApp(page, base);
  const data = await page.evaluate(`(() => {
    const rect = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom };
    };
    const body = document.querySelector('.qc-decision-body');
    return {
      conforme: rect('.qc-btn-conforme'),
      retouche: rect('.qc-btn-retouche'),
      rejete: rect('.qc-btn-rejete'),
      heading: rect('.qc-decision-heading'),
      actions: rect('.qc-actions-grid'),
      bodyGap: body ? parseFloat(getComputedStyle(body).rowGap) : null,
      sessionInCard: Boolean(document.querySelector('.qc-main-card .qc-session-line')),
      sessionCurrent: document.querySelector('.qc-session-current')?.textContent || '',
    };
  })()`);

  for (const key of ['conforme', 'retouche', 'rejete', 'heading', 'actions']) {
    assert.ok(data[key], `${label} : élément introuvable (${key})`);
  }

  assert.ok(
    data.conforme.width >= 300,
    `${label} : action CONFORME trop étroite (${data.conforme.width}px)`,
  );
  assert.ok(
    data.conforme.height >= data.retouche.height + 48,
    `${label} : CONFORME doit rester l'action dominante (${data.conforme.height}px vs ${data.retouche.height}px)`,
  );

  const horizontalGap = data.retouche.x - data.conforme.right;
  const minHorizontalGap = viewport.width >= 901 ? 16 : 12;
  assert.ok(
    horizontalGap >= minHorizontalGap - 0.5,
    `${label} : espace horizontal trop faible entre CONFORME et les actions secondaires (${horizontalGap}px)`,
  );
  const verticalGap = data.rejete.y - data.retouche.bottom;
  assert.ok(
    verticalGap >= 11.5,
    `${label} : espace vertical trop faible entre RETOUCHE et REJETÉ (${verticalGap}px)`,
  );
  assert.ok(
    Math.abs(data.retouche.y - data.conforme.y) <= 1.5 &&
      Math.abs(data.rejete.bottom - data.conforme.bottom) <= 1.5,
    `${label} : colonnes de décision non alignées (haut ${data.retouche.y}/${data.conforme.y}, bas ${data.rejete.bottom}/${data.conforme.bottom})`,
  );

  const headingGap = data.actions.y - data.heading.bottom;
  assert.ok(
    headingGap >= 15.5,
    `${label} : espace trop faible entre la consigne et les actions (${headingGap}px)`,
  );
  assert.ok(
    data.bodyGap !== null && data.bodyGap >= 15.5,
    `${label} : rythme vertical du corps de décision trop serré (${data.bodyGap}px)`,
  );
  assert.equal(data.sessionInCard, true, `${label} : le contexte de session doit être intégré à la carte`);
  assert.equal(data.sessionCurrent, '85e pièce contrôlée', `${label} : contexte de session inattendu`);
}

async function auditWorkspace(page, base, viewport) {
  const label = `Poste ${viewport.label}`;
  await gotoApp(page, base);
  const metrics = await assertNoOverflow(page, label);
  assertInside(metrics.viewport, metrics.mainCard, `${label} : carte principale`);
  assertInside(metrics.viewport, metrics.feedback, `${label} : barre de feedback`);
  assertInside(metrics.viewport, metrics.footer, `${label} : pied de page`);
  await getFontIssues(page, label);
  await assertTargets(
    page,
    [
      '.qc-nav-tab',
      '.qc-mode-btn',
      '.qc-nav-settings',
      '.qc-btn-conforme',
      '.qc-btn-retouche',
      '.qc-btn-rejete',
      '.qc-btn-undo',
      '.qc-link-history',
    ],
    44,
    label,
  );

  // État d'erreur d'enregistrement (alerte dans l'espace de travail)
  await armStorageFailure(page, 'sessions');
  await clickConforme(page);
  await waitForWorkspaceError(page);
  const errorMetrics = await assertNoOverflow(page, `${label} — alerte d'échec`);
  assertInside(errorMetrics.viewport, errorMetrics.alert, `${label} — alerte d'échec : alerte`);
  assertInside(errorMetrics.viewport, errorMetrics.feedback, `${label} — alerte d'échec : feedback`);
  assertInside(errorMetrics.viewport, errorMetrics.footer, `${label} — alerte d'échec : pied de page`);
  const alertBox = await getRect(page, '.qc-save-alert');
  assert.ok(
    alertBox.scrollWidth <= alertBox.clientWidth + 1,
    `${label} — alerte d'échec : texte tronqué horizontalement`,
  );
  await getFontIssues(page, `${label} — alerte d'échec`);
  await assertTargets(page, ['.qc-btn-retry'], 44, `${label} — alerte d'échec`);
  await disarmStorageFailure(page);

  // Historique
  await gotoApp(page, base, '?view=history');
  await waitForHistory(page);
  const historyMetrics = await assertNoOverflow(page, `${label} — historique`);
  await getFontIssues(page, `${label} — historique`);
  await assertTargets(page, ['.qc-btn-back'], 44, `${label} — historique`);
  // La carte d'événements remplit la hauteur restante (pas d'espace mort en tablette).
  const historyCard = await getRect(page, '.qc-history-card');
  assertInside(historyMetrics.viewport, historyCard, `${label} — historique : carte`);
  assert.ok(
    historyCard.bottom >= historyMetrics.viewport.height - 48,
    `${label} — historique : la liste ne remplit pas la hauteur (bas ${historyCard.bottom} < ${historyMetrics.viewport.height - 48})`,
  );
  await clickBack(page);
  await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");

  // Ordres
  await clickNavTab(page, 'Ordres');
  await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
  const ordersMetrics = await assertNoOverflow(page, `${label} — ordres`);
  await getFontIssues(page, `${label} — ordres`);
  await assertTargets(page, ['.qc-btn-back', '.qc-btn-backup'], 44, `${label} — ordres`);
  // La grille d'ordres absorbe l'espace libre : la configuration des références reste en bas.
  const ordersRefs = await getRect(page, '.qc-refs');
  assert.ok(ordersRefs, `${label} — ordres : panneau de références introuvable`);
  assert.ok(
    ordersRefs.bottom >= ordersMetrics.viewport.height - 56,
    `${label} — ordres : espace mort sous la liste (bas ${ordersRefs.bottom} < ${ordersMetrics.viewport.height - 56})`,
  );

  // Modale de sauvegarde et restauration
  await click(page, '.qc-btn-backup');
  await page.waitFor("Boolean(document.querySelector('[data-testid=backup-modal]'))", {
    message: `${label} — sauvegarde : modale non affichée`,
  });
  await page.waitFor("Boolean(document.querySelector('.qc-backup-counts'))");
  const backupMetrics = await assertNoOverflow(page, `${label} — sauvegarde`);
  const backupModal = await getRect(page, '.qc-backup-modal');
  assertInside(backupMetrics.viewport, backupModal, `${label} — sauvegarde : modale`);
  assert.ok(
    backupModal.scrollWidth <= backupModal.clientWidth + 1,
    `${label} — sauvegarde : débordement horizontal interne`,
  );
  const backupBody = await getRect(page, '.qc-backup-body');
  assert.ok(
    backupBody.scrollWidth <= backupBody.clientWidth + 1,
    `${label} — sauvegarde : corps tronqué horizontalement`,
  );
  await getFontIssues(page, `${label} — sauvegarde`);
  await assertTargets(
    page,
    [
      '.qc-backup-close',
      '.qc-modal-close',
      '.qc-backup-export',
      '.qc-backup-choose',
    ],
    44,
    `${label} — sauvegarde`,
  );
  const backupFooterInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-backup-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-backup-foot').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1 && footer.right <= modal.right + 1;
  })()`);
  assert.equal(backupFooterInside, true, `${label} — sauvegarde : pied de modale hors du cadre`);
  await click(page, '.qc-backup-close');
  await page.waitFor("!document.querySelector('[data-testid=backup-modal]')");

  await clickBack(page);
  await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
}

async function auditModals(page, base, viewport) {
  const label = `Modales ${viewport.label}`;

  // Modale de défauts remplie (défauts, localisation, commentaire, photo)
  await gotoApp(page, base, '?modal=retouche&loc=col,ourlet');
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await setComment(page, 'Fermeture à reprendre');
  await attachPhoto(page);
  await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
  let metrics = await assertNoOverflow(page, `${label} — retouche`);
  assertInside(metrics.viewport, metrics.modal, `${label} — retouche`);
  let modalBox = await getRect(page, '.qc-defect-modal');
  assert.ok(modalBox.scrollWidth <= modalBox.clientWidth + 1, `${label} — retouche : débordement horizontal interne`);
  await getFontIssues(page, `${label} — retouche`);
  await assertTargets(
    page,
    [
      '.qc-modal-close',
      '.qc-zone-item',
      '.qc-defect-card',
      '.qc-comment-input',
      '.qc-foot-right .qc-btn-cancel',
      '.qc-foot-right .qc-btn-validate',
    ],
    44,
    `${label} — retouche`,
  );
  await assertTargets(page, ['.qc-location-chip'], 36, `${label} — retouche localisation`);
  await assertTargets(page, ['.qc-photo-remove'], 28, `${label} — retouche photo jointe`);
  const footerInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-defect-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-modal-foot').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1 && footer.right <= modal.right + 1;
  })()`);
  assert.equal(footerInside, true, `${label} — retouche : pied de modale hors du cadre`);

  // Modale de défauts avec barre d'erreur d'enregistrement
  await gotoApp(page, base, '?modal=retouche');
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await armStorageFailure(page, 'sessions');
  await clickValidate(page);
  await waitForModalError(page);
  metrics = await assertNoOverflow(page, `${label} — erreur retouche`);
  assertInside(metrics.viewport, metrics.modal, `${label} — erreur retouche`);
  const alertBox = await getRect(page, '.qc-modal-backdrop .qc-save-alert');
  assertInside(metrics.viewport, alertBox, `${label} — erreur retouche : alerte`);
  assert.ok(alertBox.scrollWidth <= alertBox.clientWidth + 1, `${label} — erreur retouche : alerte tronquée`);
  await getFontIssues(page, `${label} — erreur retouche`);
  await assertTargets(
    page,
    [
      '.qc-defect-modal .qc-btn-retry',
      '.qc-photo-btn',
      '.qc-foot-right .qc-btn-cancel',
      '.qc-foot-right .qc-btn-validate',
    ],
    44,
    `${label} — erreur retouche`,
  );
  const errorFooterInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-defect-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-modal-foot').getBoundingClientRect();
    const alert = document.querySelector('.qc-modal-backdrop .qc-save-alert').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1 && alert.bottom <= footer.top + 1;
  })()`);
  assert.equal(errorFooterInside, true, `${label} — erreur retouche : pied ou alerte hors cadre`);
  await disarmStorageFailure(page);

  // Confirmation de rejet
  await gotoApp(page, base, '?modal=reject-confirm');
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
  metrics = await assertNoOverflow(page, `${label} — confirmation rejet`);
  assertInside(metrics.viewport, metrics.modal, `${label} — confirmation rejet`);
  modalBox = await getRect(page, '.qc-reject-modal');
  assert.ok(modalBox.scrollWidth <= modalBox.clientWidth + 1, `${label} — rejet : débordement horizontal interne`);
  await getFontIssues(page, `${label} — confirmation rejet`);
  await assertTargets(
    page,
    ['.qc-reject-foot .qc-btn-cancel', '.qc-btn-reject-confirm'],
    44,
    `${label} — confirmation rejet`,
  );

  // Confirmation de rejet avec barre d'erreur d'enregistrement
  await gotoApp(page, base, '?modal=reject-confirm');
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
  await armStorageFailure(page, 'sessions');
  await clickConfirmReject(page);
  await waitForModalError(page);
  metrics = await assertNoOverflow(page, `${label} — erreur rejet`);
  assertInside(metrics.viewport, metrics.modal, `${label} — erreur rejet`);
  const rejectAlert = await getRect(page, '.qc-modal-backdrop .qc-save-alert');
  assertInside(metrics.viewport, rejectAlert, `${label} — erreur rejet : alerte`);
  await getFontIssues(page, `${label} — erreur rejet`);
  await assertTargets(
    page,
    ['.qc-reject-modal .qc-btn-retry', '.qc-reject-foot .qc-btn-cancel', '.qc-btn-reject-confirm'],
    44,
    `${label} — erreur rejet`,
  );
  const rejectFooterInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-reject-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-reject-foot').getBoundingClientRect();
    const alert = document.querySelector('.qc-modal-backdrop .qc-save-alert').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1 && alert.bottom <= footer.top + 1;
  })()`);
  assert.equal(rejectFooterInside, true, `${label} — erreur rejet : pied ou alerte hors cadre`);
  await disarmStorageFailure(page);
}

function assertFigureFit(figure, label) {
  assert.ok(figure, `${label} : illustration absente`);
  assert.equal(figure.placeholder, false, `${label} : espace réservé inattendu`);
  assert.equal(figure.imgLoaded, true, `${label} : image non chargée`);
  assert.equal(figure.objectFit, 'contain', `${label} : ajustement déformant`);
  assert.ok(figure.fits, `${label} : image hors du cadre`);
  const naturalRatio = figure.naturalWidth / figure.naturalHeight;
  const renderedRatio = figure.renderedWidth / figure.renderedHeight;
  const delta = Math.abs(renderedRatio / naturalRatio - 1);
  assert.ok(delta <= 0.02, `${label} : proportions altérées (${(delta * 100).toFixed(2)} %)`);
}

async function auditGarments(page, base, viewport) {
  const label = `Illustrations ${viewport.label}`;
  await gotoApp(page, base);
  await getFontIssues(page, `${label} — espace réservé`);

  for (const [garmentId, width, height] of [
    ['veste-face-dos-annotee', 1625, 752],
    ['salopette-bretelles', 401, 981],
  ]) {
    await selectGarment(page, garmentId);
    await waitForGarment(page, garmentId, 'workspace');
    const metrics = await assertNoOverflow(page, `${label} — ${garmentId}`);
    assertInside(metrics.viewport, metrics.mainCard, `${label} — ${garmentId} : carte principale`);
    assertInside(metrics.viewport, metrics.feedback, `${label} — ${garmentId} : feedback`);
    assertInside(metrics.viewport, metrics.footer, `${label} — ${garmentId} : pied de page`);
    const state = await getGarmentState(page);
    assertFigureFit(state.workspace, `${label} — ${garmentId} : poste`);
    assert.equal(state.workspace.naturalWidth, width, `${label} — ${garmentId} : largeur source`);
    assert.equal(state.workspace.naturalHeight, height, `${label} — ${garmentId} : hauteur source`);
    await getFontIssues(page, `${label} — ${garmentId}`);
    await assertTargets(page, ['.qc-garment-select'], 38, `${label} — sélecteur d’illustration`);
    const pickerBox = await getRect(page, '.qc-garment-select');
    assert.ok(pickerBox.scrollWidth <= pickerBox.clientWidth + 1, `${label} — sélecteur tronqué`);
  }

  // Modale d'identification des défauts avec illustration
  await clickRetouche(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await waitForGarment(page, 'salopette-bretelles', 'affected');
  let metrics = await assertNoOverflow(page, `${label} — modale retouche`);
  assertInside(metrics.viewport, metrics.modal, `${label} — modale retouche`);
  const defectModalBox = await getRect(page, '.qc-defect-modal');
  assert.ok(
    defectModalBox.scrollWidth <= defectModalBox.clientWidth + 1,
    `${label} — modale retouche : débordement horizontal interne`,
  );
  let state = await getGarmentState(page);
  assertFigureFit(state.affected, `${label} — modale retouche : illustration`);
  await getFontIssues(page, `${label} — modale retouche`);
  await assertTargets(page, ['.qc-location-chip'], 36, `${label} — modale retouche : localisation`);
  await click(page, '.qc-foot-right .qc-btn-cancel');
  await waitForModalGone(page);

  // Confirmation de rejet avec illustration
  await clickRejete(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await clickDefectCard(page, 'Tache');
  await clickValidate(page);
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
  await waitForGarment(page, 'salopette-bretelles', 'reject');
  metrics = await assertNoOverflow(page, `${label} — confirmation rejet`);
  assertInside(metrics.viewport, metrics.modal, `${label} — confirmation rejet`);
  const rejectModalBox = await getRect(page, '.qc-reject-modal');
  assert.ok(
    rejectModalBox.scrollWidth <= rejectModalBox.clientWidth + 1,
    `${label} — confirmation rejet : débordement horizontal interne`,
  );
  state = await getGarmentState(page);
  assertFigureFit(state.reject, `${label} — confirmation rejet : illustration`);
  await getFontIssues(page, `${label} — confirmation rejet`);
  await assertTargets(
    page,
    ['.qc-reject-foot .qc-btn-cancel', '.qc-btn-reject-confirm'],
    44,
    `${label} — confirmation rejet`,
  );
  await click(page, '.qc-reject-foot .qc-btn-cancel');
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await click(page, '.qc-foot-right .qc-btn-cancel');
  await waitForModalGone(page);

  // Échec d'enregistrement d'une nouvelle illustration : ancienne conservée, aucun débordement
  await armStorageFailure(page, 'meta');
  await selectGarment(page, 'veste-longue-travail');
  await waitForWorkspaceError(page);
  metrics = await assertNoOverflow(page, `${label} — erreur illustration`);
  assertInside(metrics.viewport, metrics.alert, `${label} — erreur illustration : alerte`);
  assertInside(metrics.viewport, metrics.feedback, `${label} — erreur illustration : feedback`);
  assertInside(metrics.viewport, metrics.footer, `${label} — erreur illustration : pied de page`);
  state = await getGarmentState(page);
  assert.equal(state.selectValue, 'salopette-bretelles', `${label} — sélection précédente conservée`);
  assertFigureFit(state.workspace, `${label} — erreur illustration : poste`);
  await getFontIssues(page, `${label} — erreur illustration`);
  await assertTargets(page, ['.qc-btn-retry'], 44, `${label} — erreur illustration : reprise`);
  await disarmStorageFailure(page);
}

async function auditSettings(page, base, viewport) {
  const label = `Paramètres ${viewport.label}`;
  await gotoApp(page, base);
  await click(page, '.qc-nav-settings');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-modal]'))", {
    message: `${label} : modale non affichée`,
  });
  let metrics = await assertNoOverflow(page, label);
  let modal = await getRect(page, '.qc-settings-modal');
  assertInside(metrics.viewport, modal, `${label} : modale`);
  assert.ok(modal.scrollWidth <= modal.clientWidth + 1, `${label} : débordement horizontal interne`);
  const bodyOverflow = await page.evaluate(`(() => {
    const body = document.querySelector('.qc-settings-body');
    return body.scrollWidth <= body.clientWidth + 1;
  })()`);
  assert.equal(bodyOverflow, true, `${label} : corps tronqué horizontalement`);
  await getFontIssues(page, label);
  await assertTargets(
    page,
    [
      '.qc-modal-close',
      '.qc-switch',
      '.qc-sound-level',
      '.qc-btn-test-sounds',
      '.qc-settings-close',
    ],
    44,
    label,
  );
  const footerInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-settings-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-settings-foot').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1 && footer.right <= modal.right + 1;
  })()`);
  assert.equal(footerInside, true, `${label} : pied de modale hors du cadre`);

  // Échec d'enregistrement des préférences : alerte lisible sans débordement
  await armStorageFailure(page, 'meta');
  await click(page, '[data-testid=sound-toggle]');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-error]'))", {
    message: `${label} : erreur de préférences non affichée`,
  });
  metrics = await assertNoOverflow(page, `${label} — erreur préférences`);
  modal = await getRect(page, '.qc-settings-modal');
  assertInside(metrics.viewport, modal, `${label} — erreur préférences : modale`);
  const alert = await getRect(page, '.qc-settings-alert');
  assertInside(metrics.viewport, alert, `${label} — erreur préférences : alerte`);
  assert.ok(
    alert.scrollWidth <= alert.clientWidth + 1,
    `${label} — erreur préférences : alerte tronquée`,
  );
  const bodyOverflowError = await page.evaluate(`(() => {
    const body = document.querySelector('.qc-settings-body');
    return body.scrollWidth <= body.clientWidth + 1;
  })()`);
  assert.equal(bodyOverflowError, true, `${label} — erreur préférences : corps tronqué horizontalement`);
  const errorFooterInside = await page.evaluate(`(() => {
    const modal = document.querySelector('.qc-settings-modal').getBoundingClientRect();
    const footer = document.querySelector('.qc-settings-foot').getBoundingClientRect();
    return footer.bottom <= modal.bottom + 1 && footer.top >= modal.top - 1;
  })()`);
  assert.equal(errorFooterInside, true, `${label} — erreur préférences : pied hors cadre`);
  await getFontIssues(page, `${label} — erreur préférences`);
  await assertTargets(
    page,
    ['.qc-settings-alert .qc-btn-retry', '.qc-sound-level', '.qc-settings-close'],
    44,
    `${label} — erreur préférences`,
  );
  await disarmStorageFailure(page);
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')", {
    message: `${label} : modale toujours ouverte`,
  });
}

async function auditBootScreens(base, viewport) {
  const label = `Démarrage ${viewport.label}`;
  const errorPreload = `(() => {
    window.__qcFailOpen = true;
    const originalOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function patchedOpen(...args) {
      if (window.__qcFailOpen) throw new Error('IndexedDB indisponible (test)');
      return originalOpen.apply(this, args);
    };
  })();`;
  const errorPage = await launchBrowser({ width: viewport.width, height: viewport.height, preloadScript: errorPreload });
  try {
    await errorPage.navigate(`${base}/`);
    await errorPage.waitFor("Boolean(document.querySelector('.qc-boot-card.error'))", {
      message: `${label} : écran d'erreur non affiché`,
    });
    const metrics = await assertNoOverflow(errorPage, `${label} — erreur`);
    const card = await getRect(errorPage, '.qc-boot-card');
    assertInside(metrics.viewport, card, `${label} — erreur : carte`);
    assert.ok(card.scrollWidth <= card.clientWidth + 1, `${label} — erreur : contenu tronqué`);
    await getFontIssues(errorPage, `${label} — erreur`);
    await assertTargets(errorPage, ['.qc-boot-retry'], 44, `${label} — erreur`);
  } finally {
    await errorPage.close();
  }

  const loadingPreload = `(() => { IDBFactory.prototype.open = function pendingOpen() { return {}; }; })();`;
  const loadingPage = await launchBrowser({
    width: viewport.width,
    height: viewport.height,
    preloadScript: loadingPreload,
  });
  try {
    await loadingPage.navigate(`${base}/`);
    await loadingPage.waitFor("Boolean(document.querySelector('.qc-boot-spinner'))", {
      message: `${label} : écran de chargement non affiché`,
    });
    const metrics = await assertNoOverflow(loadingPage, `${label} — chargement`);
    const card = await getRect(loadingPage, '.qc-boot-card');
    assertInside(metrics.viewport, card, `${label} — chargement : carte`);
    await getFontIssues(loadingPage, `${label} — chargement`);
  } finally {
    await loadingPage.close();
  }
}

export async function runLayoutSuite({ base }) {
  const page = await launchBrowser({ width: 1280, height: 800 });
  try {
    const cases = [];
    for (const viewport of VIEWPORTS) {
      cases.push({
        name: `Poste, historique, ordres et alerte d'échec — ${viewport.label}`,
        async run() {
          await page.setViewport(viewport.width, viewport.height);
          await auditWorkspace(page, base, viewport);
        },
      });
      cases.push({
        name: `Hiérarchie de la zone de décision — ${viewport.label}`,
        async run() {
          await page.setViewport(viewport.width, viewport.height);
          await auditDecisionComposition(page, base, viewport);
        },
      });
      cases.push({
        name: `Modales (retouche, rejet, erreurs d'enregistrement) — ${viewport.label}`,
        async run() {
          await page.setViewport(viewport.width, viewport.height);
          await auditModals(page, base, viewport);
        },
      });
      cases.push({
        name: `Écrans de démarrage (chargement et erreur) — ${viewport.label}`,
        async run() {
          await auditBootScreens(base, viewport);
        },
      });
      cases.push({
        name: `Illustrations intégrées (poste, modales, erreur) — ${viewport.label}`,
        async run() {
          await page.setViewport(viewport.width, viewport.height);
          await auditGarments(page, base, viewport);
        },
      });
      cases.push({
        name: `Paramètres et retour sonore — ${viewport.label}`,
        async run() {
          await page.setViewport(viewport.width, viewport.height);
          await auditSettings(page, base, viewport);
        },
      });
    }

    const summary = await runCases('Mise en page et lisibilité (3 formats)', cases, { base });
    return summary;
  } finally {
    await page.close();
  }
}
