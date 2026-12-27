import { useEffect, useState } from 'react';
import { getPhotoBlob } from '../storage/photoRepository';

/**
 * Loads a persisted photo Blob from the local database and exposes a fresh
 * object URL for display. The URL is revoked when the photo changes or the
 * component unmounts.
 */
export function useStoredPhotoUrl(photoId) {
  const [state, setState] = useState({ status: photoId ? 'loading' : 'idle', url: null });

  useEffect(() => {
    if (!photoId) {
      setState({ status: 'idle', url: null });
      return undefined;
    }
    let cancelled = false;
    let objectUrl = null;
    setState({ status: 'loading', url: null });
    getPhotoBlob(photoId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ status: 'ready', url: objectUrl });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', url: null });
      });
    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    };
  }, [photoId]);

  return state;
}
