export const DB_MODULE = '/src/qc/storage/database.js';

export async function waitAppReady(page, timeout = 20000) {
  await page.waitFor("Boolean(document.querySelector('.qc-topnav'))", { timeout, message: 'Application non chargée' });
}

export async function resetDatabaseInPage(page) {
  return page.evaluate(
    `(async () => { const mod = await import(${JSON.stringify(DB_MODULE)}); await mod.deleteDatabase(); return true; })()`,
  );
}

export async function gotoApp(page, base, query = '') {
  await resetDatabaseInPage(page).catch(() => {});
  await page.navigate(`${base}/${query}`);
  await waitAppReady(page);
}

export async function reloadApp(page) {
  await page.reload();
  await waitAppReady(page);
}

export async function getDomState(page) {
  return page.evaluate(`(() => {
    const text = (root, selector) => {
      const el = (root || document).querySelector(selector);
      return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
    };
    const navMetas = Array.from(document.querySelectorAll('.qc-nav-meta')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    const numbers = Array.from(document.querySelectorAll('.qc-outcome-number')).map((el) => Number(el.textContent.trim()));
    const activeCounters = document.querySelectorAll('.qc-counters .qc-counter-value').length;
    return {
      controlled: Number(text(document, '.qc-counter-value')),
      formula: text(document, '.qc-counter-formula'),
      conforme: numbers[0],
      retouche: numbers[1],
      rejete: numbers[2],
      occ: text(document, '.qc-occ-value'),
      rate: text(document, '.qc-rate-value'),
      clock: navMetas[1] || null,
      syncLabel: text(document, '.qc-nav-sync'),
      syncTitle: document.querySelector('.qc-nav-sync')?.getAttribute('title') || null,
      sessionCurrent: text(document, '.qc-session-current'),
      pieceNumber: text(document, '.qc-piece-number'),
      feedback: text(document, '.qc-feedback-text'),
      feedbackTone: document.querySelector('.qc-feedback')?.className.replace('qc-feedback ', '') || null,
      undoDisabled: Boolean(document.querySelector('.qc-btn-undo')?.disabled),
      undoLabel: text(document, '.qc-btn-undo span'),
      modeChip: Boolean(document.querySelector('.qc-mode-chip')),
      alert: text(document, '.qc-workspace .qc-save-alert-text'),
      modal: document.querySelector('.qc-defect-modal') ? 'defects' : document.querySelector('.qc-reject-modal') ? 'reject' : null,
      modalError: text(document, '.qc-modal-backdrop .qc-save-alert-text'),
      counterCount: activeCounters,
      modeActive: text(document, '.qc-mode-btn.active'),
      progressValue: text(document, '.qc-progress-value'),
      progressFoot: text(document, '.qc-progress-foot'),
      progressNow: document.querySelector('.qc-progress-track')?.getAttribute('aria-valuenow') ?? null,
      progressMax: document.querySelector('.qc-progress-track')?.getAttribute('aria-valuemax') ?? null,
      footer: text(document, '.qc-footer'),
      syncAria: document.querySelector('.qc-nav-sync')?.getAttribute('aria-label') || null,
    };
  })()`);
}

export async function getDraftState(page) {
  return page.evaluate(`(() => {
    const modal = document.querySelector('.qc-defect-modal, .qc-reject-modal');
    const text = (selector) => {
      const el = document.querySelector(selector);
      return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
    };
    return {
      modal: modal ? (modal.classList.contains('qc-defect-modal') ? 'defects' : 'reject') : null,
      selectedCards: Array.from(document.querySelectorAll('.qc-defect-card[aria-pressed="true"] .qc-defect-name')).map((el) => el.textContent.trim()),
      chips: Array.from(document.querySelectorAll('.qc-affected-name')).map((el) => el.textContent.trim()),
      locationChips: Array.from(document.querySelectorAll('.qc-location-chip[aria-pressed="true"]')).map((el) => el.getAttribute('aria-label')),
      pins: document.querySelectorAll('.qc-affected-garment .qc-garment-pin').length,
      defectLabels: Array.from(document.querySelectorAll('.qc-defect-card .qc-defect-name')).map((el) => el.textContent.trim()),
      categoryLabels: Array.from(document.querySelectorAll('.qc-zone-item')).map((el) => el.textContent.trim()),
      activeCategory: text('.qc-zone-item.active'),
      defectModalClass: document.querySelector('.qc-defect-modal')?.className || null,
      rejectItems: Array.from(document.querySelectorAll('.qc-reject-item-name')).map((el) => el.textContent.trim()),
      rejectExtra: Array.from(document.querySelectorAll('.qc-reject-extra')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim()),
      rejectContext: text('.qc-reject-context'),
      photoName: text('.qc-photo-preview span'),
      comment: document.querySelector('.qc-comment-input') ? document.querySelector('.qc-comment-input').value : null,
      photoPreview: Boolean(document.querySelector('.qc-photo-preview')),
      photoPreviewSrc: document.querySelector('.qc-photo-preview img')?.getAttribute('src') || null,
      validateLabel: text('.qc-foot-right .qc-btn-validate'),
      validateDisabled: document.querySelector('.qc-foot-right .qc-btn-validate')?.disabled ?? null,
      confirmLabel: text('.qc-btn-reject-confirm'),
      confirmDisabled: document.querySelector('.qc-btn-reject-confirm')?.disabled ?? null,
      error: text('.qc-modal-backdrop .qc-save-alert-text'),
      saving: Boolean(modal && modal.querySelector('[aria-busy="true"]')),
      rejectTitle: text('.qc-reject-title'),
      rejectPhoto: Boolean(document.querySelector('.qc-reject-photo')),
    };
  })()`);
}

export async function getHistory(page) {
  return page.evaluate(`(() => Array.from(document.querySelectorAll('.qc-history-row')).filter((row) => !row.classList.contains('qc-history-head')).map((row) => {
    const cells = Array.from(row.children).map((cell) => cell.textContent.replace(/\\s+/g, ' ').trim());
    const img = row.querySelector('.qc-history-photo');
    return {
      cells,
      time: cells[0],
      sequence: cells[1],
      mode: cells[2],
      outcome: cells[3],
      detail: cells[cells.length - 1],
      hasPhoto: Boolean(img),
      photoSrc: img ? img.getAttribute('src') : null,
      photoWidth: img ? img.naturalWidth : 0,
      photoAlt: img ? img.getAttribute('alt') : null,
      photoDataId: img ? img.getAttribute('data-testid') : null,
    };
  }))()`);
}

export async function getHistorySummary(page) {
  return page.evaluate(`(() => ({
    title: document.querySelector('.qc-page-title')?.textContent.replace(/\\s+/g, ' ').trim() || null,
    sub: document.querySelector('.qc-page-sub')?.textContent.replace(/\\s+/g, ' ').trim() || null,
    rows: document.querySelectorAll('.qc-history-row:not(.qc-history-head)').length,
  }))()`);
}

export async function click(page, selector) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Élément introuvable : ' + ${JSON.stringify(selector)});
    if (el.disabled) throw new Error('Élément désactivé : ' + ${JSON.stringify(selector)});
    el.click();
    return true;
  })()`);
}

export async function clickText(page, selector, text) {
  return page.evaluate(`(() => {
    const wanted = ${JSON.stringify(text)};
    const el = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find((node) => node.textContent.replace(/\\s+/g, ' ').trim() === wanted);
    if (!el) throw new Error('Élément introuvable : ' + ${JSON.stringify(selector)} + ' / ' + wanted);
    if (el.disabled) throw new Error('Élément désactivé : ' + wanted);
    el.click();
    return true;
  })()`);
}

export async function clickAriaLabel(page, label) {
  return page.evaluate(`(() => {
    const el = document.querySelector('[aria-label=' + JSON.stringify(${JSON.stringify(label)}) + ']');
    if (!el) throw new Error('Élément aria-label introuvable : ' + ${JSON.stringify(label)});
    el.click();
    return true;
  })()`);
}

export async function clickDefectCard(page, label) {
  return page.evaluate(`(() => {
    const wanted = ${JSON.stringify(label)};
    const card = Array.from(document.querySelectorAll('.qc-defect-card')).find((node) => node.querySelector('.qc-defect-name')?.textContent.trim() === wanted);
    if (!card) throw new Error('Défaut introuvable : ' + wanted);
    if (card.disabled) throw new Error('Défaut désactivé : ' + wanted);
    card.click();
    return true;
  })()`);
}

export async function setComment(page, value) {
  return page.evaluate(`(() => {
    const input = document.querySelector('.qc-comment-input');
    if (!input) throw new Error('Champ commentaire introuvable');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
}

export async function attachPhoto(page) {
  return page.evaluate(`(async () => {
    const input = document.querySelector('.qc-file-input');
    if (!input) throw new Error('Champ photo introuvable');
    const blob = await new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      const context = canvas.getContext('2d');
      context.fillStyle = '#B45309';
      context.fillRect(0, 0, 64, 48);
      context.fillStyle = '#FFFFFF';
      context.fillRect(10, 10, 20, 12);
      canvas.toBlob(resolve, 'image/png');
    });
    const file = new File([blob], 'defaut.png', { type: 'image/png' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { name: file.name, size: file.size, type: file.type };
  })()`);
}

export async function selectGarment(page, garmentId) {
  return page.evaluate(`(() => {
    const select = document.querySelector('#qc-garment-select');
    if (!select) throw new Error('Sélecteur d’illustration introuvable');
    if (select.disabled) throw new Error('Sélecteur d’illustration désactivé');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(select, ${JSON.stringify(garmentId)} || '');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

export async function getGarmentState(page) {
  return page.evaluate(`(() => {
    const readFigure = (rootSelector) => {
      const root = document.querySelector(rootSelector);
      if (!root) return null;
      const figure = root.matches('.qc-garment-figure') ? root : root.querySelector('.qc-garment-figure');
      const placeholder = Boolean(figure && figure.matches('[data-testid="garment-placeholder"]'));
      const img = root.querySelector('.qc-garment-img');
      const box = figure ? figure.getBoundingClientRect() : null;
      const imgBox = img ? img.getBoundingClientRect() : null;
      return {
        found: true,
        garmentId: figure ? figure.getAttribute('data-garment-id') : null,
        views: figure ? figure.getAttribute('data-garment-views') : null,
        placeholder,
        placeholderText: placeholder ? figure.textContent.replace(/\\s+/g, ' ').trim() : null,
        imgSrc: img ? img.getAttribute('src') : null,
        imgAlt: img ? img.getAttribute('alt') : null,
        imgLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
        naturalWidth: img ? img.naturalWidth : 0,
        naturalHeight: img ? img.naturalHeight : 0,
        renderedWidth: imgBox ? Math.round(imgBox.width * 100) / 100 : 0,
        renderedHeight: imgBox ? Math.round(imgBox.height * 100) / 100 : 0,
        boxWidth: box ? Math.round(box.width * 100) / 100 : 0,
        boxHeight: box ? Math.round(box.height * 100) / 100 : 0,
        fits: Boolean(box && imgBox && imgBox.left >= box.left - 1 && imgBox.right <= box.right + 1 && imgBox.top >= box.top - 1 && imgBox.bottom <= box.bottom + 1),
        objectFit: img ? getComputedStyle(img).objectFit : null,
      };
    };
    const select = document.querySelector('#qc-garment-select');
    const options = select ? Array.from(select.options).map((option) => ({ value: option.value, label: option.textContent.trim() })) : [];
    return {
      selectValue: select ? select.value : null,
      selectDisabled: select ? select.disabled : null,
      selectHeight: select ? Math.round(select.getBoundingClientRect().height) : null,
      options,
      pickerLabel: document.querySelector('.qc-garment-picker-label')?.textContent.trim() || null,
      headerSub: document.querySelector('.qc-garment-sub')?.textContent.replace(/\\s+/g, ' ').trim() || null,
      workspace: readFigure('.qc-garment-visual'),
      affected: readFigure('.qc-affected-garment'),
      reject: readFigure('.qc-reject-garment'),
    };
  })()`);
}

export async function waitForGarment(page, garmentId, scope = 'workspace', timeout = 6000) {
  const rootSelectors = {
    workspace: '.qc-garment-visual',
    affected: '.qc-affected-garment',
    reject: '.qc-reject-garment',
  };
  const rootSelector = rootSelectors[scope] || scope;
  if (garmentId) {
    await page.waitFor(
      `(() => {
        const root = document.querySelector(${JSON.stringify(rootSelector)});
        if (!root) return false;
        const figure = root.matches('.qc-garment-figure') ? root : root.querySelector('.qc-garment-figure');
        const img = root.querySelector('.qc-garment-img');
        return Boolean(
          figure &&
          figure.getAttribute('data-garment-id') === ${JSON.stringify(garmentId)} &&
          img &&
          img.complete &&
          img.naturalWidth > 0
        );
      })()`,
      { timeout, message: `Illustration non chargée (${garmentId}) dans ${scope}` },
    );
  } else {
    await page.waitFor(
      `(() => {
        const root = document.querySelector(${JSON.stringify(rootSelector)});
        return Boolean(root && root.querySelector('[data-testid="garment-placeholder"]'));
      })()`,
      { timeout, message: `Espace réservé absent dans ${scope}` },
    );
  }
}

export async function getStoredGarmentAssignments(page) {
  return page.evaluate(`(async () => {
    const repo = await import('/src/qc/storage/garmentRepository.js');
    const db = await import('/src/qc/storage/database.js');
    const schema = await import('/src/qc/storage/schema.js');
    const assignments = await repo.loadGarmentAssignments();
    const raw = await db.withTransaction([schema.STORES.META], 'readonly', async (transaction) => {
      const record = await db.requestAsPromise(transaction.objectStore(schema.STORES.META).get(repo.GARMENT_ASSIGNMENTS_KEY));
      return record ? { key: record.key, value: record.value } : null;
    });
    return { assignments, raw };
  })()`);
}

export const clickConforme = (page) => click(page, '.qc-btn-conforme');
export const clickRetouche = (page) => click(page, '.qc-btn-retouche');
export const clickRejete = (page) => click(page, '.qc-btn-rejete');
export const clickValidate = (page) => click(page, '.qc-foot-right .qc-btn-validate');
export const clickCancelModal = (page) => click(page, '.qc-foot-right .qc-btn-cancel');
export const clickModalClose = (page) => click(page, '.qc-modal-close');
export const clickUndo = (page) => click(page, '.qc-btn-undo');
export const clickHistoryLink = (page) => click(page, '.qc-link-history');
export const clickBack = (page) => click(page, '.qc-btn-back');
export const clickConfirmReject = (page) => click(page, '.qc-btn-reject-confirm');
export const clickRejectBack = (page) => click(page, '.qc-reject-foot .qc-btn-cancel');
export const clickRetry = (page) => click(page, '.qc-btn-retry');
export const clickMode = (page, label) => clickText(page, '.qc-mode-btn', label);
export const clickNavTab = (page, label) => clickText(page, '.qc-nav-tab', label);

export async function waitForFeedback(page, expectedText, timeout = 6000) {
  await page.waitFor(
    `(document.querySelector('.qc-feedback-text')?.textContent || '').includes(${JSON.stringify(expectedText)})`,
    { timeout, message: `Feedback attendu : ${expectedText}` },
  );
}

export async function waitForHistory(page) {
  await page.waitFor("Boolean(document.querySelector('.qc-page-card'))", { message: 'Historique non affiché' });
}

export async function waitForModalGone(page, timeout = 6000) {
  await page.waitFor("!document.querySelector('.qc-defect-modal, .qc-reject-modal')", {
    timeout,
    message: 'Modale toujours ouverte',
  });
}

export async function waitForModalError(page, timeout = 6000) {
  await page.waitFor("Boolean(document.querySelector('.qc-modal-backdrop .qc-save-alert-text'))", {
    timeout,
    message: 'Erreur de modale non affichée',
  });
  return getDraftState(page);
}

export async function waitForWorkspaceError(page, timeout = 6000) {
  await page.waitFor("Boolean(document.querySelector('.qc-workspace .qc-save-alert-text'))", {
    timeout,
    message: 'Alerte d’enregistrement non affichée',
  });
  return getDomState(page);
}

export async function setViewportSize(page, width, height) {
  await page.setViewport(width, height);
}

export async function getLayoutMetrics(page) {
  return page.evaluate(`(() => {
    const doc = document.documentElement;
    const body = document.body;
    const overflowX = Math.max(doc.scrollWidth, body.scrollWidth) - window.innerWidth;
    const overflowY = Math.max(doc.scrollHeight, body.scrollHeight) - window.innerHeight;
    const rect = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), bottom: Math.round(box.bottom), right: Math.round(box.right) };
    };
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      overflowX,
      overflowY,
      modal: rect('.qc-defect-modal, .qc-reject-modal'),
      footer: rect('.qc-footer'),
      alert: rect('.qc-save-alert'),
      feedback: rect('.qc-feedback'),
      mainCard: rect('.qc-main-card'),
    };
  })()`);
}

export async function armStorageFailure(page, storeName) {
  return page.evaluate(`(() => {
    const proto = IDBObjectStore.prototype;
    if (!proto.__qcOriginalPut) proto.__qcOriginalPut = proto.put;
    proto.put = function patchedPut(...args) {
      if (window.__qcFailNextPut && !window.__qcFailNextPut.used && this.name === window.__qcFailNextPut.store) {
        window.__qcFailNextPut.used = true;
        throw new Error('Panne locale simulée');
      }
      return proto.__qcOriginalPut.apply(this, args);
    };
    window.__qcFailNextPut = { store: ${JSON.stringify(storeName)}, used: false };
    return true;
  })()`);
}

export async function disarmStorageFailure(page) {
  return page.evaluate(`(() => {
    const proto = IDBObjectStore.prototype;
    if (proto.__qcOriginalPut) proto.put = proto.__qcOriginalPut;
    delete proto.__qcOriginalPut;
    window.__qcFailNextPut = null;
    return true;
  })()`);
}

export async function getFailureUsed(page) {
  return page.evaluate("Boolean(window.__qcFailNextPut && window.__qcFailNextPut.used)");
}

export async function installSavingObserver(page) {
  return page.evaluate(`(() => {
    window.__qcSavingObserved = [];
    const record = () => {
      const modal = document.querySelector('.qc-defect-modal, .qc-reject-modal');
      const confirm = document.querySelector('.qc-btn-reject-confirm');
      const validate = document.querySelector('.qc-foot-right .qc-btn-validate');
      const conforme = document.querySelector('.qc-btn-conforme');
      const hits = [];
      if (modal && modal.querySelector('[aria-busy="true"]')) hits.push('modal-busy');
      if (confirm && confirm.textContent.includes('Enregistrement')) hits.push('confirm-saving');
      if (validate && validate.textContent.includes('Enregistrement')) hits.push('validate-saving');
      if (conforme && conforme.getAttribute('aria-busy') === 'true') hits.push('conforme-saving');
      if (document.querySelector('.qc-btn-conforme')?.disabled) hits.push('actions-disabled');
      if (hits.length) {
        window.__qcSavingObserved.push({
          hits: hits.join('|'),
          feedback: document.querySelector('.qc-feedback-text')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          modal: Boolean(document.querySelector('.qc-defect-modal, .qc-reject-modal')),
          controlled: Number(document.querySelector('.qc-counter-value')?.textContent || 0),
        });
      }
    };
    if (window.__qcSavingObserver) window.__qcSavingObserver.disconnect();
    window.__qcSavingObserver = new MutationObserver(record);
    window.__qcSavingObserver.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    record();
    return true;
  })()`);
}

export async function getSavingObserved(page) {
  return page.evaluate("window.__qcSavingObserved || []");
}

export async function getStoredState(page) {
  return page.evaluate(`(async () => {
    const sessionRepo = await import('/src/qc/storage/sessionRepository.js');
    const inspectionRepo = await import('/src/qc/storage/inspectionRepository.js');
    const state = await sessionRepo.loadInspectionState();
    const events = await inspectionRepo.listEvents(state.session.id);
    const last = events.length ? events[events.length - 1] : null;
    return {
      sessionCount: state.session.current.sessionCount,
      clock: state.session.current.clock,
      counts: state.session.current.counts,
      occurrences: state.session.current.occurrences,
      pastLength: state.session.past.length,
      revision: state.session.revision,
      lastActionId: state.session.current.lastAction.id,
      eventsCount: events.length,
      eventIds: events.map((event) => event.id),
      eventSync: events.map((event) => ({ sequence: event.sequence, syncStatus: event.syncStatus, origin: event.origin })),
      pendingSync: events.filter((event) => event.syncStatus === 'pending').length,
      lastEvent: last
        ? {
            id: last.id,
            sequence: last.sequence,
            time: last.time,
            mode: last.mode,
            outcome: last.outcome,
            defectIds: last.defectIds,
            locationIds: last.locationIds,
            comment: last.comment,
            photoAttached: last.photoAttached,
            photoId: last.photoId,
            origin: last.origin,
            syncStatus: last.syncStatus,
            syncAttempts: last.syncAttempts,
            syncError: last.syncError,
            actionId: last.actionId,
            recordedAt: last.recordedAt,
          }
        : null,
    };
  })()`);
}

export async function getStoredPhotos(page) {
  return page.evaluate(`(async () => {
    const database = await import('/src/qc/storage/database.js');
    const schema = await import('/src/qc/storage/schema.js');
    return database.withTransaction([schema.STORES.PHOTOS], 'readonly', async (transaction) => {
      const records = await database.requestAsPromise(transaction.objectStore(schema.STORES.PHOTOS).getAll());
      return records.map((record) => ({ id: record.id, name: record.name, size: record.size, type: record.type, isBlob: record.blob instanceof Blob, keys: Object.keys(record) }));
    });
  })()`);
}

export async function getUrlLifecycle(page) {
  return page.evaluate("window.__qcUrlLifecycle || { created: 0, revoked: 0 }");
}

export async function installUrlLifecycleTracker(page) {
  return page.evaluate(`(() => {
    if (!window.__qcUrlLifecyclePatched) {
      const originalCreate = URL.createObjectURL.bind(URL);
      const originalRevoke = URL.revokeObjectURL.bind(URL);
      window.__qcUrlLifecycle = { created: 0, revoked: 0, createdList: [], revokedList: [] };
      URL.createObjectURL = (value) => {
        const url = originalCreate(value);
        window.__qcUrlLifecycle.created += 1;
        window.__qcUrlLifecycle.createdList.push(url);
        return url;
      };
      URL.revokeObjectURL = (url) => {
        window.__qcUrlLifecycle.revoked += 1;
        window.__qcUrlLifecycle.revokedList.push(url);
        return originalRevoke(url);
      };
      window.__qcUrlLifecyclePatched = true;
    }
    window.__qcUrlLifecycle.created = 0;
    window.__qcUrlLifecycle.revoked = 0;
    window.__qcUrlLifecycle.createdList = [];
    window.__qcUrlLifecycle.revokedList = [];
    return true;
  })()`);
}

export async function getActiveElementInfo(page) {
  return page.evaluate(`(() => ({
    tag: document.activeElement ? document.activeElement.tagName : null,
    cls: document.activeElement ? document.activeElement.className : null,
  }))()`);
}

export async function pressEscape(page) {
  return page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), true");
}

export async function doubleClick(page, selector) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Élément introuvable : ' + ${JSON.stringify(selector)});
    if (el.disabled) throw new Error('Élément désactivé : ' + ${JSON.stringify(selector)});
    el.click();
    el.click();
    return true;
  })()`);
}
