import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useExpense } from '../../context/ExpenseContext';
import { MAX_SPENDEE_BYTES, parseSpendeeCSV, planSpendeeImport } from '../../utils/spendeeImport';
import './personal.css';

export function SpendeeImportPanel() {
  const { setActiveTab, personal } = useExpense();
  const { rows } = personal;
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

  async function importCSV() {
    if (!preview || busy) return;
    setBusy(true);
    try {
      const { added, enriched } = plan;
      await personal.importRows(preview);
      setPreview(null);
      setError('');
      setNotice(`Added ${added} new records and restored details for ${enriched} existing records. Grocery records were not changed.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="glass-panel personal-import">
      <summary><FileSpreadsheet size={18} aria-hidden="true" /> Import past Spendee records</summary>
      <p className="personal-muted">Use this for old history only. For new purchases, use Add Transaction. Imports follow your Personal sync setting and do not change Groceries.</p>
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
            <button className="btn btn-primary" onClick={importCSV} disabled={busy || (!plan.added && !plan.enriched)}>Save to Personal Expenses</button>
            <button className="btn btn-secondary" onClick={() => setPreview(null)}>Cancel</button>
          </div>
        </div>
      )}
    </details>
  );
}
