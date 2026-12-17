import { useEffect, useMemo, useState } from 'react';
import { openDB } from 'idb';
import { PERSONAL_STORAGE_KEY } from '../utils/spendeeImport';
import { checkHistory, combine, fromBackup, initial, possibleRepeats, restorePlan, version, viewOf } from './personal';

let database;
const store = () => database ??= openDB('expense-tracker-personal-v2', 1, {
  upgrade(db) { db.createObjectStore('ledgers'); }
});
const original = 'spendwise_' + PERSONAL_STORAGE_KEY;
const accountKey = uid => 'account:' + uid;
const empty = { history: [], last: null };
const changed = 'The ledger changed. Please reopen this record.';
const signal = 'personal-ledger-updated';

async function read(uid) {
  const db = await store();
  if (!await db.get('ledgers', 'initialized')) {
    // Leave the exact v1 localStorage value untouched, even on a quota failure.
    const raw = localStorage.getItem(original) ?? '[]';
    const history = combine(await initial(JSON.parse(raw)));
    const tx = db.transaction('ledgers', 'readwrite');
    if (!await tx.store.get('initialized')) {
      await tx.store.put({ ...empty, history }, 'device');
      await tx.store.put(true, 'initialized');
    }
    await tx.done;
  }
  const tx = db.transaction('ledgers');
  const owner = await tx.store.get('owner');
  const key = owner ? accountKey(uid) : 'device';
  const value = await tx.store.get(key);
  if (owner && !uid) throw Error('Sign back in to open your personal ledger.');
  if (!value && (!owner || uid === owner)) throw Error('Local ledger unavailable. Restore from a backup.');
  return { ...(value || empty), key, uid };
}

// IndexedDB serializes read-modify-write across tabs. No UI success before commit.
async function update(session, transform, enable = false) {
  const db = await store();
  const tx = db.transaction('ledgers', 'readwrite');
  const owner = await tx.store.get('owner');
  if ((owner ? accountKey(session.uid) : 'device') !== session.key) throw Error(changed);
  const saved = await tx.store.get(session.key);
  if (!saved && (session.key === 'device' || session.history.length)) throw Error(changed);
  const current = saved || empty;
  const key = enable ? accountKey(session.uid) : session.key;
  const next = transform(current);
  if (enable && !owner) await tx.store.put(session.uid, 'owner');
  await tx.store.put(next, key);
  await tx.done;
  return { ...next, key, uid: session.uid };
}

export function usePersonal(user, loading) {
  const uid = user?.uid || '';
  const [state, setState] = useState(null);
  const [problem, setProblem] = useState('');
  const [status, setStatus] = useState('loading');
  const [tick, retry] = useState(0);
  const session = state?.uid === uid && !loading ? state : null;
  const history = session?.history || empty.history;
  const view = useMemo(() => viewOf(history), [history]);
  const repeats = useMemo(() => possibleRepeats(view.rows), [view.rows]);
  const enabled = !!(uid && session?.enabled);
  const refresh = () => retry(n => n + 1);

  useEffect(() => {
    if (loading) return;
    let stopped = false, unsubscribe, sequence = 0;
    const verified = new Map();
    let queue = Promise.resolve();
    const fail = e => {
      if (stopped) return;
      setProblem(e.name === 'QuotaExceededError' ? 'Storage full. Export a backup before retrying.' : e.message);
      setStatus('error');
    };
    const start = async () => {
      setProblem('');
      setStatus('loading');
      const local = await read(uid);
      if (stopped) return;
      setState(local);
      if (!uid || !local.enabled) return setStatus('local');
      const cloud = await import('./cloud');
      if (stopped) return;
      setStatus('syncing');
      unsubscribe = cloud.watchPersonal(uid, (remote, offline) => {
        if (stopped) return;
        const ticket = ++sequence;
        setStatus(offline ? 'offline' : 'syncing');
        if (!remote) return;
        queue = queue.then(async () => {
          if (stopped || sequence !== ticket) return;
          // Verify changed documents only during a large multi-batch upload.
          const changedDocs = remote.filter(v => verified.get(v.key) !== JSON.stringify(v));
          await checkHistory(changedDocs);
          for (const v of changedDocs) verified.set(v.key, JSON.stringify(v));
          if (stopped || sequence !== ticket) return;
          const keys = new Set(remote.map(v => v.key));
          let missing;
          const merged = await update(local, current => {
            missing = current.history.filter(v => !keys.has(v.key));
            return { ...current, history: combine(current.history, remote),
              last: missing.length ? current.last : Date.now() };
          });
          if (stopped || sequence !== ticket) return;
          setState(merged);
          if (missing.length) {
            // Only a subsequent server snapshot can mark this device synced.
            await cloud.uploadPersonal(uid, missing);
          } else {
            setProblem('');
            setStatus('synced');
          }
        }).catch(fail);
      }, fail);
    };
    start().catch(fail);
    const notify = e => { if (e.key === signal) refresh(); };
    const visible = () => { if (!document.hidden && uid) refresh(); };
    window.addEventListener('storage', notify);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', visible);
    return () => {
      stopped = true;
      unsubscribe?.();
      window.removeEventListener('storage', notify);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [uid, loading, tick]);

  const save = async (records, { enable, restore, expected } = {}) => {
    if (!session) throw Error('Personal ledger unavailable. Try again after it loads.');
    const next = await update(session, current => {
      if (expected) {
        const live = viewOf(current.history).heads.get(expected.id) || [];
        if (live.map(v => v.key).sort().join() !== expected.keys.join()) throw Error(changed);
      }
      const additions = restore ? restorePlan(current.history, records) : records;
      return { ...current, history: combine(current.history, additions), enabled: !!(enable || current.enabled) };
    }, enable);
    setState(next);
    setStatus(next.enabled ? 'syncing' : 'local');
    try { localStorage.setItem(signal, crypto.randomUUID()); } catch { /* IDB commit already succeeded */ }
    refresh();
    return next;
  };
  const keys = id => (view.heads.get(id) || []).map(v => v.key).sort();
  const edit = async (row, previous, deleted = false, resolve = false) => {
    const parents = keys(row.id);
    if (previous && (!parents.includes(previous) || (!resolve && view.conflicts.some(c => c[0].row.id === row.id)))) throw Error(changed);
    if (!previous && parents.length) throw Error(changed);
    await save([await version(row, parents, deleted)], { expected: { id: row.id, keys: parents } });
  };
  return {
    ...view, repeats, enabled, ready: !!session, status, problem, last: session?.last, refresh,
    enable: () => save([], { enable: true }),
    edit,
    importRows: async rows => save(await initial(rows)),
    backup: () => {
      if (!session) throw Error('Wait for the personal ledger to load.');
      return { personalExpenses: view.rows, personalHistory: history };
    },
    restore: async data => {
      const incoming = await fromBackup(data);
      const additions = restorePlan(history, incoming);
      const count = viewOf(additions).rows.length;
      if (!window.confirm('Add ' + count + ' missing personal records? Existing IDs, edits and deletions will be kept.')) return false;
      await save(incoming, { restore: true });
      return true;
    }
  };
}
