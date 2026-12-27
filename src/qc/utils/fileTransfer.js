import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function isNativePlatform() {
  return Capacitor.isNativePlatform();
}

export function buildBackupFileName(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `alsico-qc-sauvegarde-${stamp}.json`;
}

export function serializeBackup(backup) {
  return JSON.stringify(backup, null, 2);
}

export function readTextFile(file) {
  if (file && typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsText(file);
  });
}

function isCancelError(error) {
  const message = String((error && error.message) || '').toLowerCase();
  return message.includes('cancel');
}

/**
 * Exports the serialised backup. On the web this downloads a JSON file; on
 * Android it writes the JSON to the app cache and opens the system share sheet
 * so the inspector can save it to Files, Drive or another target.
 */
export async function exportBackupFile(backup) {
  const fileName = buildBackupFileName();
  const json = serializeBackup(backup);
  if (!isNativePlatform()) {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { method: 'download', fileName };
  }

  const written = await Filesystem.writeFile({
    path: fileName,
    data: json,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    const canShare = await Share.canShare();
    if (!canShare || !canShare.value) {
      return { method: 'cache', fileName, uri: written.uri };
    }
    await Share.share({
      title: 'Sauvegarde ALSICO QC',
      text: `Sauvegarde locale ALSICO QC — ${fileName}`,
      files: [written.uri],
      dialogTitle: 'Enregistrer la sauvegarde',
    });
    return { method: 'share', fileName, uri: written.uri };
  } catch (error) {
    if (isCancelError(error)) {
      return { method: 'cache', fileName, uri: written.uri, cancelled: true };
    }
    throw error;
  }
}
