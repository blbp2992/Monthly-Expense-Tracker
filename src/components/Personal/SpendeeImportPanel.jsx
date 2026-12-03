import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useExpense } from '../../context/ExpenseContext';
import { loadFromStorage, saveToStorage } from '../../utils/storage';
import { MAX_SPENDEE_BYTES, PERSONAL_STORAGE_KEY, parseSpendeeCSV, planSpendeeImport } from '../../utils/spendeeImport';
import './personal.css';

export function SpendeeImportPanel() {
  const { setActiveTab } = useExpense();
  const [rows, setRows] = useState(() => {
    const data = loadFromStorage(PERSONAL_STORAGE_KEY, []);
    return Array.isArray(data) ? data : [];
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const input = useRef(null);
  const plan = useMemo(() => preview ? planSpendeeImport(rows, preview) : null, [rows, preview]);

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
    const { rows: next, added, enriched } = planSpendeeImport(saved, preview ?? []);
    if (!added && !enriched) {
      setRows(saved);
      setNotice('These rows and their details are already in this browser’s personal ledger.');
      setPreview(null);
      return;
    }
    if (!saveToStorage(PERSONAL_STORAGE_KEY, next)) {
      setError('Could not save in this browser. No import was applied. Keep your original CSV.');
      return;
    }
    setRows(next);
    setPreview(null);
    setError('');
    setNotice(`Added ${added} new records and restored details for ${enriched} existing records. Grocery records were not changed.`);
  }

  return (
    <details className="glass-panel personal-import">
      <summary><FileSpreadsheet size={18} aria-hidden="true" /> Import past Spendee records</summary>
      <p className="personal-muted">Use this for old history only. For new purchases, use Add Transaction. Imported records stay on this device and do not change Groceries.</p>
      <div className="personal-actions">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Reading CSV…' : 'Choose Spendee CSV'}
        </button>
        {notice && <button className="btn btn-secondary" onClick={() => setActiveTab('personal-transactions')}>View personal transactions</button>}
      </div>
      <input ref={input} type="file" accept=".csv,text/csv" onChange={openCSV} hidden aria-label="Spendee CSV file" />
      {error && <p role="alert" className="personal-error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {preview && plan && (
        <div className="personal-preview">
          <strong>Import preview</strong>
          <p>{preview.length} rows read · {plan.added} new · {plan.enriched} to fill in · {preview.length - plan.added - plan.enriched} unchanged.</p>
          <div className="personal-actions">
            <button className="btn btn-primary" onClick={importCSV} disabled={!plan.added && !plan.enriched}>Save to Personal Expenses</button>
            <button className="btn btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </div>
      )}
    </details>
  );
}
