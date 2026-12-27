import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseClient, getSupabaseConfig } from './supabaseClient.js';
import {
  getPendingSyncSummary,
  pullLatestScheduleFromSupabase,
  subscribeToScheduleRealtime,
  syncQcEventsAndAnnulments,
} from './supabaseSyncAdapter.js';
import './cloud-sync-bar.css';

/**
 * Touch-friendly, brand-consistent Cloud Sync & Auth bar for QC Mobile (Android).
 * Automatically syncs QC events/annulments UP to Supabase and Study 4 schedules DOWN
 * via Supabase Realtime whenever signed in & online.
 */
export function CloudSyncBar() {
  const config = getSupabaseConfig();
  const [user, setUser] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { tone: 'ok' | 'err' | 'warn', text: string }
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const autoPushTimerRef = useRef(null);
  const initialSyncDoneForUserRef = useRef(null);

  const refreshPending = useCallback(async () => {
    try {
      const s = await getPendingSyncSummary();
      setPending(s.totalPending);
    } catch {
      // ignore offline DB read race
    }
  }, []);

  const handleSync = useCallback(async ({ silentIfClean = false } = {}) => {
    setBusy(true);
    try {
      const [pushRes, schedRes] = await Promise.all([
        syncQcEventsAndAnnulments(),
        pullLatestScheduleFromSupabase(),
      ]);
      await refreshPending();

      const parts = [];
      if (pushRes.code !== 'UP_TO_DATE' || !silentIfClean) {
        parts.push(pushRes.message);
      }
      if (schedRes.updated) {
        parts.push(schedRes.message);
      } else if (!schedRes.ok && schedRes.code !== 'AUTH_REQUIRED') {
        parts.push(schedRes.message);
      }

      if (parts.length > 0) {
        const tone =
          !pushRes.ok && pushRes.code !== 'SYNC_PARTIAL'
            ? 'err'
            : pushRes.code === 'SYNC_PARTIAL' || (!schedRes.ok && schedRes.code !== 'AUTH_REQUIRED')
              ? 'warn'
              : 'ok';
        setStatus({ tone, text: parts.join(' · ') });
      }
    } finally {
      setBusy(false);
    }
  }, [refreshPending]);

  useEffect(() => {
    refreshPending();
    const client = getSupabaseClient();
    if (!client) return undefined;
    client.auth.getSession().then(({ data }) => setUser(data?.session?.user || null));
    const { data: sub } = client.auth.onAuthStateChange((_ev, session) => {
      setUser(session?.user || null);
    });
    const onOnline = () => {
      setIsOnline(true);
      refreshPending().then(() => {
        if (user) handleSync({ silentIfClean: false });
      });
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      sub?.subscription?.unsubscribe?.();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshPending, handleSync, user]);

  // Auto-sync bidirectionally when user signs in, on Realtime schedule update, and after recording events
  useEffect(() => {
    if (!user || !isOnline) return undefined;
    if (initialSyncDoneForUserRef.current !== user.id) {
      initialSyncDoneForUserRef.current = user.id;
      handleSync({ silentIfClean: true });
    }

    const unsubSchedule = subscribeToScheduleRealtime({
      onChange: () => {
        pullLatestScheduleFromSupabase().then((res) => {
          if (res.updated) setStatus({ tone: 'ok', text: res.message });
        });
      },
    });

    const onLocalEventRecorded = () => {
      refreshPending();
      if (autoPushTimerRef.current) window.clearTimeout(autoPushTimerRef.current);
      autoPushTimerRef.current = window.setTimeout(() => {
        syncQcEventsAndAnnulments().then((res) => {
          refreshPending();
          if (res.ok && res.code !== 'UP_TO_DATE') {
            setStatus({ tone: 'ok', text: `Auto-sync : ${res.message}` });
          } else if (!res.ok && res.code !== 'UP_TO_DATE') {
            setStatus({ tone: 'warn', text: res.message });
          }
        });
      }, 1200);
    };

    window.addEventListener('alsico-qc-event-recorded', onLocalEventRecorded);
    return () => {
      unsubSchedule();
      window.removeEventListener('alsico-qc-event-recorded', onLocalEventRecorded);
      if (autoPushTimerRef.current) window.clearTimeout(autoPushTimerRef.current);
    };
  }, [user, isOnline, handleSync, refreshPending]);

  if (!config.configured) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) return;
    setBusy(true);
    setStatus(null);
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setStatus({ tone: 'err', text: `Connexion refusée : ${error.message}` });
    } else {
      setShowLogin(false);
      setPassword('');
      await handleSync();
    }
  };

  const handleLogout = async () => {
    const client = getSupabaseClient();
    await client?.auth.signOut();
    setStatus({ tone: 'warn', text: 'Mode hors ligne local actif.' });
  };

  const dotClass = !isOnline
    ? 'qcs-dot offline'
    : !user
      ? 'qcs-dot idle'
      : pending > 0
        ? 'qcs-dot pending'
        : 'qcs-dot ok';

  return (
    <div className="qcs-bar" role="region" aria-label="Synchronisation cloud ALSICO QC">
      <div className="qcs-row">
        <div className="qcs-status">
          <span className={dotClass} aria-hidden="true" />
          <div className="qcs-text">
            <div className="qcs-title">
              <span>ALSICO Sync</span>
              {!isOnline && <span className="qcs-pill warn">Hors ligne</span>}
              {isOnline && user && pending > 0 && (
                <span className="qcs-pill pending">{pending} en attente</span>
              )}
              {isOnline && user && pending === 0 && (
                <span className="qcs-pill ok">À jour</span>
              )}
            </div>
            <div className="qcs-sub">
              {user ? user.email : 'Non connecté — stockage local actif'}
            </div>
          </div>
        </div>

        <div className="qcs-actions">
          {user ? (
            <>
              <button
                type="button"
                className="qcs-btn qcs-btn-primary"
                disabled={busy || !isOnline}
                onClick={handleSync}
              >
                {busy ? 'Sync…' : pending > 0 ? `Synchroniser (${pending})` : 'Synchroniser'}
              </button>
              <button type="button" className="qcs-btn qcs-btn-ghost" onClick={handleLogout}>
                Quitter
              </button>
            </>
          ) : (
            <button
              type="button"
              className="qcs-btn qcs-btn-primary"
              onClick={() => setShowLogin((v) => !v)}
            >
              {showLogin ? 'Fermer' : 'Connexion'}
            </button>
          )}
        </div>
      </div>

      {status && (
        <div className={`qcs-feedback ${status.tone}`} role="status">
          {status.text}
        </div>
      )}

      {showLogin && !user && (
        <form onSubmit={handleLogin} className="qcs-login">
          <input
            type="email"
            required
            autoComplete="username"
            placeholder="Email inspectrice"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="qcs-input"
          />
          <input
            type="password"
            required
            autoComplete="current-password"
            placeholder="Mot de passe"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="qcs-input"
          />
          <button type="submit" disabled={busy} className="qcs-btn qcs-btn-primary qcs-btn-full">
            {busy ? 'Vérification…' : 'Se connecter'}
          </button>
        </form>
      )}
    </div>
  );
}
