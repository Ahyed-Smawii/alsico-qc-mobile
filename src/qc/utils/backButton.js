/**
 * Decides what the Android hardware/gesture back button should do.
 *
 * Returns one of: 'ignore', 'close-settings', 'close-backup', 'close-photo-sheet',
 * 'back-to-defects', 'cancel-draft', 'go-inspection', 'exit'.
 */
export function resolveBackAction({
  view = 'inspection',
  stage = 'workspace',
  saving = false,
  backupOpen = false,
  settingsOpen = false,
  photoSheetOpen = false,
  scheduleModalOpen = false,
  workflowModalOpen = false,
} = {}) {
  if (saving) return 'ignore';
  if (settingsOpen) return 'close-settings';
  if (backupOpen) return 'close-backup';
  if (scheduleModalOpen) return 'close-schedule-import';
  if (workflowModalOpen) return 'close-workflow-modal';
  if (stage === 'reject-confirm') return 'back-to-defects';
  if (stage === 'defects') return photoSheetOpen ? 'close-photo-sheet' : 'cancel-draft';
  if (view !== 'inspection') return 'go-inspection';
  return 'exit';
}
