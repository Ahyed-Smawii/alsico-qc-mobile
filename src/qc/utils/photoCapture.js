import { Camera } from '@capacitor/camera';
import { Filesystem } from '@capacitor/filesystem';
import { isNativePlatform } from './fileTransfer.js';

const MIME_BY_FORMAT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
};

const EXT_BY_FORMAT = {
  jpg: 'jpg',
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  gif: 'gif',
  heic: 'heic',
  heif: 'heif',
};

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function normalizeUri(uri) {
  if (!uri) return uri;
  if (uri.startsWith('file://') || uri.startsWith('content://')) return uri;
  return `file://${uri.startsWith('/') ? '' : '/'}${uri}`;
}

function buildPhotoFile(blob, format, source) {
  const normalizedFormat = String(format || '').toLowerCase();
  const type = blob.type || MIME_BY_FORMAT[normalizedFormat] || 'image/jpeg';
  const extension = EXT_BY_FORMAT[normalizedFormat] || (type === 'image/png' ? 'png' : 'jpg');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const prefix = source === 'gallery' ? 'galerie' : 'photo';
  const name = `${prefix}-${stamp}.${extension}`;
  return new File([blob], name, { type });
}

async function readMediaBlob(media) {
  if (!media) return null;
  if (media.webPath) {
    try {
      const response = await fetch(media.webPath);
      if (response.ok) {
        const blob = await response.blob();
        if (blob.size > 0) return blob;
      }
    } catch {
      /* fall through to the Filesystem reader */
    }
  }
  if (media.uri) {
    const contents = await Filesystem.readFile({ path: normalizeUri(media.uri) });
    if (typeof contents.data === 'string') {
      const format = String((media.metadata && media.metadata.format) || 'jpeg').toLowerCase();
      const type = MIME_BY_FORMAT[format] || 'image/jpeg';
      return new Blob([base64ToBytes(contents.data)], { type });
    }
    if (contents.data instanceof Blob) return contents.data;
  }
  return null;
}

export function isPhotoCancellation(error) {
  if (!error) return false;
  const message = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  if (message.includes('cancel') || message.includes('annul')) return true;
  if (['OS-PLUG-CAMR-0006', 'OS-PLUG-CAMR-0013', 'OS-PLUG-CAMR-0017', 'OS-PLUG-CAMR-0020'].includes(code)) {
    return true;
  }
  return false;
}

/**
 * Opens the native camera or Android Photo Picker and returns a File ready for
 * the existing attachment pipeline. Returns null when the user cancels.
 */
export async function captureNativePhoto(source = 'camera') {
  if (!isNativePlatform()) return null;
  let media;
  try {
    if (source === 'gallery') {
      const result = await Camera.chooseFromGallery({
        quality: 82,
        includeMetadata: true,
      });
      media = result && Array.isArray(result.results) ? result.results[0] : null;
      if (!media) return null;
    } else {
      media = await Camera.takePhoto({
        quality: 82,
        correctOrientation: true,
        saveToGallery: false,
        editable: 'no',
        includeMetadata: true,
      });
      if (!media) return null;
    }
  } catch (error) {
    if (isPhotoCancellation(error)) return null;
    throw error;
  }

  const blob = await readMediaBlob(media);
  if (!blob || blob.size === 0) {
    throw new Error('PHOTO_EMPTY');
  }
  const format = (media.metadata && media.metadata.format) || blob.type.split('/')[1] || 'jpeg';
  return buildPhotoFile(blob, format, source);
}
