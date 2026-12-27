import React, { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient, getSupabaseConfig } from './supabaseClient.js';
import { getPendingSyncSummary, syncQcEventsAndAnnulments } from './supabaseSyncAdapter.js';
import './cloud-sync-bar.css';

/**
 * Touch-friendly, brand-consistent Cloud Sync & Auth bar for QC Mobile (Android).
 * Automatically hides cleanly when Supabase env vars are not configured.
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

  const refreshPending = useCallback(async () => {
    try {
      const s = await getPendingSyncSummary();
      setPending(s.totalPending);
    } catch {
      // ignore offline DB read race
    }
  }, []);

  const handleSync = useCallback(async () => {
    setBusy(true);
    try {
      const res = await syncQcEventsAndAnnulments();
      setStatus({
        tone: res.ok ? 'ok' : res.code === 'SYNC_PARTIAL' ? 'warn' : 'err',
        text: res.message,
      });
      await refreshPending();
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
        if (user) handleSync();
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
