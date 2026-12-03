import React, { useMemo, useRef, useState } from 'react';
import { loadFromStorage, saveToStorage } from '../../utils/storage';
import {
  MAX_SPENDEE_BYTES, PERSONAL_STORAGE_KEY, newSpendeeRows, parseSpendeeCSV,
  personalMonthSummary, priorMonth, singaporeMonth
} from '../../utils/spendeeImport';
import './personal.css';

const money = (cents) => new Intl.NumberFormat('en-SG', {
  style: 'currency', currency: 'SGD'
}).format(cents / 100);

export function PersonalView() {
  const [rows, setRows] = useState(() => {
    const data = loadFromStorage(PERSONAL_STORAGE_KEY, []);
    return Array.isArray(data) ? data : [];
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [month, setMonth] = useState(priorMonth(singaporeMonth()));
  const input = useRef(null);
  const months = useMemo(() => [...new Set(rows.map(({ date }) => date.slice(0, 7)))].sort().reverse(), [rows]);
  const current = personalMonthSummary(rows, month);
  const previous = personalMonthSummary(rows, priorMonth(month));
  const newCount = preview ? newSpendeeRows(rows, preview).length : 0;

  async function openCSV(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(null);
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (file.size > MAX_SPENDEE_BYTES) throw new Error('Select a CSV file no larger than 5 MB.');
      const next = await parseSpendeeCSV(await file.text());
      if (!next.length) throw new Error('This export does not contain any transactions.');
      setPreview(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the CSV.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  function importCSV() {
    const saved = loadFromStorage(PERSONAL_STORAGE_KEY, []);
    if (!Array.isArray(saved)) {
      setError('The personal ledger couldn’t be read. Nothing changed.');
      return;
    }
    const additions = newSpendeeRows(saved, preview ?? []);
    if (!additions.length) {
      setNotice('These rows are already in this browser’s personal ledger.');
      setPreview(null);
      return;
    }
    const next = [...saved, ...additions];
    if (!saveToStorage(PERSONAL_STORAGE_KEY, next)) {
      setError('Could not save in this browser. No import was applied. Keep your original CSV.');
      return;
    }
    setRows(next);
    const available = [...new Set(next.map(({ date }) => date.slice(0, 7)))].sort().reverse();
    setMonth(available.find((x) => x < singaporeMonth()) ?? available[0]);
    setPreview(null);
    setError('');
    setNotice(`Imported ${additions.length} personal rows. Grocery records were not changed.`);
  }

  async function copySummary() {
    const lines = [
      `Personal spending | ${month} | SGD`,
      `Spending: ${money(current.expense)}; income recorded in export: ${money(current.income)}`,
      ...(previous.count ? [`Previous month (${priorMonth(month)}): ${money(previous.expense)} spending`] : []),
      ...current.categories.map(([name, cents]) => `${name}: ${money(cents)}`),
      'Spendee rows only. Transfers excluded. No helper groceries or subscription forecast added.'
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setError('');
      setNotice('Category totals copied. No transaction notes or wallet details were included.');
    } catch {
      setError('This browser did not allow clipboard access. You can still select and copy the visible totals.');
    }
  }

  return (
    <section className="glass-panel personal-view" aria-labelledby="personal-title">
      <div className="personal-heading">
        <div>
          <p className="personal-kicker">Separate ledger · SGD</p>
          <h2 id="personal-title">Personal Expenses</h2>
          <p>Review spending from Spendee without mixing it into Helper Groceries.</p>
        </div>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Reading CSV…' : 'Choose Spendee CSV'}
        </button>
        <input ref={input} type="file" accept=".csv,text/csv" onChange={openCSV} hidden aria-label="Spendee CSV file" />
      </div>
      <p className="personal-muted">Personal records are saved in this browser only. They do not sync to Firebase or go to an AI service. Import on your phone to see them there. Keep the original CSV as your backup.</p>
      {error && <p role="alert" className="personal-error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {preview && (
        <div className="personal-preview">
          <strong>Import preview</strong>
          <p>{preview.length} rows read. {newCount} new, {preview.length - newCount} already imported.</p>
          <div className="personal-actions">
            <button className="btn btn-primary" onClick={importCSV} disabled={!newCount}>Import {newCount} personal rows</button>
            <button className="btn btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </div>
      )}
      {!!rows.length && <>
        <div className="personal-actions">
          <label>Month <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select></label>
          <button className="btn btn-secondary" onClick={copySummary} disabled={!current.count}>Copy summary for Puff</button>
        </div>
        <div className="personal-stats">
          <div><span>Personal spending</span><strong>{money(current.expense)}</strong></div>
          <div><span>Income recorded</span><strong>{money(current.income)}</strong></div>
          <div><span>Previous month spending</span><strong>{previous.count ? money(previous.expense) : 'No records'}</strong></div>
        </div>
        <h3>Where your money went</h3>
        <ul className="personal-categories">
          {current.categories.map(([name, cents]) => <li key={name}><span>{name}</span><strong>{money(cents)}</strong></li>)}
        </ul>
        <p className="personal-muted">Based on imported rows only. Incomplete months can look lower. Transfers are excluded. Helper groceries and upcoming subscriptions are not added on top.</p>
      </>}
      {!rows.length && !preview && <p>No personal records yet. Choose a Spendee export to preview it first.</p>}
    </section>
  );
}
