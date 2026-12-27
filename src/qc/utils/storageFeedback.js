export const BOOT_ERROR_MESSAGE =
  "Impossible de charger les données locales. Vérifiez que le stockage du navigateur est disponible, puis réessayez.";

export const SAVE_ERROR_MESSAGE =
  "L'enregistrement local a échoué. La pièce n'a pas été enregistrée et votre saisie est conservée. Réessayez.";

export const VALIDATION_ERROR_MESSAGE =
  "La saisie est incomplète : la pièce n'a pas été enregistrée. Vérifiez les défauts puis réessayez.";

export const QUOTA_ERROR_MESSAGE =
  "L'espace de stockage local est insuffisant. La pièce n'a pas été enregistrée et votre saisie est conservée.";

export const UNDO_ERROR_MESSAGE =
  "L'annulation n'a pas pu être enregistrée. La dernière action est conservée. Réessayez.";

export const GARMENT_SAVE_ERROR_MESSAGE =
  "L'illustration n'a pas pu être enregistrée. La sélection précédente est conservée. Réessayez.";

export const PHOTO_ERROR_MESSAGE =
  "La photo n'a pas pu être ajoutée. Vérifiez l'appareil photo ou la galerie, puis réessayez.";

export const BACKUP_EXPORT_ERROR_MESSAGE =
  "L'export de la sauvegarde a échoué. Aucune donnée locale n'a été modifiée. Réessayez.";

export const BACKUP_READ_ERROR_MESSAGE =
  "Impossible de lire le fichier de sauvegarde. Aucune donnée locale n'a été modifiée.";

export const BACKUP_RESTORE_ERROR_MESSAGE =
  "La restauration a échoué. Les données locales n'ont pas été modifiées. Réessayez.";

export const SOUND_PREFERENCES_ERROR_MESSAGE =
  "Les préférences sonores n'ont pas pu être enregistrées. Le réglage reste actif pour cette session. Réessayez.";

export function describeBootError() {
  return BOOT_ERROR_MESSAGE;
}

export function describeSaveError(error) {
  if (error && error.code === 'VALIDATION_FAILED') return VALIDATION_ERROR_MESSAGE;
  if (error && error.code === 'QUOTA_EXCEEDED') return QUOTA_ERROR_MESSAGE;
  if (
    error &&
    ['TARGET_REACHED', 'PERIOD_PAUSED', 'PERIOD_CLOSED', 'PERIOD_NOT_FOUND'].includes(error.code)
  ) {
    return error.message;
  }
  return SAVE_ERROR_MESSAGE;
}

export function describeUndoError(error) {
  if (error && error.code === 'NOTHING_TO_UNDO') {
    return "Aucune action à annuler. Réessayez après un nouvel enregistrement.";
  }
  if (error && ['PERIOD_PAUSED', 'PERIOD_CLOSED', 'PERIOD_NOT_FOUND'].includes(error.code)) {
    return error.message;
  }
  return UNDO_ERROR_MESSAGE;
}

export function describeGarmentError() {
  return GARMENT_SAVE_ERROR_MESSAGE;
}

export function describePhotoError() {
  return PHOTO_ERROR_MESSAGE;
}

export function describeSoundPreferencesError() {
  return SOUND_PREFERENCES_ERROR_MESSAGE;
}

function backupValidationMessage(error) {
  if (error && (error.code === 'BACKUP_INVALID' || error.code === 'BACKUP_UNSUPPORTED_VERSION')) {
    return error.message;
  }
  return null;
}

export function describeBackupImportError(error) {
  const validation = backupValidationMessage(error);
  if (validation) return `Sauvegarde refusée : ${validation} Les données locales n'ont pas été modifiées.`;
  return BACKUP_READ_ERROR_MESSAGE;
}

export function describeBackupRestoreError(error) {
  const validation = backupValidationMessage(error);
  if (validation) return `Restauration refusée : ${validation} Les données locales n'ont pas été modifiées.`;
  return BACKUP_RESTORE_ERROR_MESSAGE;
}

export const WORKSTATION_SAVE_ERROR_MESSAGE =
  "La configuration du poste de travail n'a pas pu être enregistrée. La configuration précédente est conservée. Réessayez.";

export const ORDER_CREATE_ERROR_MESSAGE =
  "L'ordre de fabrication n'a pas pu être enregistré. Aucune donnée locale n'a été modifiée. Réessayez.";

export const ORDER_ACTIVATE_ERROR_MESSAGE =
  "Impossible d'ouvrir cet ordre sur cet appareil. Les données locales n'ont pas été modifiées. Réessayez.";

export function describeWorkstationSaveError() {
  return WORKSTATION_SAVE_ERROR_MESSAGE;
}

export function describeOrderError(error) {
  if (error && error.code === 'VALIDATION_FAILED') return error.message;
  if (error && error.code === 'ORDER_EXISTS') return error.message;
  if (error && error.code === 'ORDER_NOT_FOUND') return ORDER_ACTIVATE_ERROR_MESSAGE;
  return ORDER_CREATE_ERROR_MESSAGE;
}
