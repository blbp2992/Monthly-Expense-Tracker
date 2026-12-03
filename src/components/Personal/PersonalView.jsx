import React, { useMemo, useRef, useState } from 'react';
import { loadFromStorage, saveToStorage } from '../../utils/storage';
import {
  MAX_SPENDEE_BYTES, PERSONAL_STORAGE_KEY, createPersonalExpense, filterPersonalRecords, parseSpendeeCSV, planSpendeeImport,
  personalMonthSummary, priorMonth, singaporeDate, singaporeMonth
} from '../../utils/spendeeImport';
import { ENTRY_CATEGORIES, ExpenseEntrySheet } from './ExpenseEntrySheet';
import './personal.css';

const recordTime = new Intl.DateTimeFormat('en-SG', {
  timeZone: 'Asia/Singapore', hour: 'numeric', minute: '2-digit'
});
const PAGE_SIZE = 40;

const money = (cents) => new Intl.NumberFormat('en-SG', {
  style: 'currency', currency: 'SGD'
}).format(cents / 100);

export function PersonalView({ view, onNavigate }) {
  const isDashboard = view === 'dashboard';
  const [rows, setRows] = useState(() => {
    const data = loadFromStorage(PERSONAL_STORAGE_KEY, []);
    return Array.isArray(data) ? data : [];
  });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [month, setMonth] = useState(singaporeMonth);
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [allDates, setAllDates] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [draft, setDraft] = useState(null);
  const [draftError, setDraftError] = useState('');
  const categoryChoices = useMemo(() => [...new Set([
    ...ENTRY_CATEGORIES,
    ...rows.filter((row) => row.type === 'expense').map((row) => row.category)
  ])], [rows]);
  const walletChoices = useMemo(() => [...new Set(rows.map((row) => row.details?.wallet).filter(Boolean))], [rows]);
  const input = useRef(null);
  const months = useMemo(() => [...new Set([singaporeMonth(), ...rows.map(({ date }) => date.slice(0, 7))])].sort().reverse(), [rows]);
  const current = personalMonthSummary(rows, month);
  const previous = personalMonthSummary(rows, priorMonth(month));
  const plan = useMemo(() => preview ? planSpendeeImport(rows, preview) : null, [rows, preview]);
  const matching = useMemo(() => filterPersonalRecords(rows, {
    month: allDates ? '' : month, category, query
  }), [rows, allDates, month, category, query]);
  const recent = useMemo(() => filterPersonalRecords(rows, { month }).slice(0, 3), [rows, month]);
  const missingDetails = rows.some((row) => !row.details);
  const categoryOptions = useMemo(() => [...new Set(rows
    .filter((row) => allDates || row.date.startsWith(month + '-'))
    .map((row) => row.category))].sort((a, b) => a.localeCompare(b)), [rows, month, allDates]);

  function changeMonth(nextMonth) {
    setMonth(nextMonth);
    setCategory('');
    setVisibleCount(PAGE_SIZE);
  }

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
    const available = [...new Set(next.map(({ date }) => date.slice(0, 7)))].sort().reverse();
    if (!saved.length) changeMonth(available.find((x) => x < singaporeMonth()) ?? available[0]);
    setPreview(null);
    setError('');
    setNotice(`Added ${added} new records and restored details for ${enriched} existing records. Grocery records were not changed.`);
  }

  function openExpense(row = null) {
    setDraftError('');
    setDraft(row ? {
      id: row.id, amount: (row.cents / 100).toFixed(2), date: row.date, category: row.category,
      note: row.details?.note ?? '', wallet: row.details?.wallet ?? '', labels: row.details?.labels ?? ''
    } : {
      id: null, amount: '', date: singaporeDate(), category: '', note: '',
      wallet: walletChoices.length === 1 ? walletChoices[0] : '', labels: ''
    });
  }

  function saveExpense(e) {
    e.preventDefault();
    setDraftError('');
    try {
      const entry = createPersonalExpense(draft, draft.id);
      const saved = loadFromStorage(PERSONAL_STORAGE_KEY, []);
      if (!Array.isArray(saved)) throw new Error('The personal ledger couldn’t be read.');
      if (draft.id && !saved.some((row) => row.id === draft.id && row.details?.source === 'manual')) {
        throw new Error('This manual record is no longer in the ledger.');
      }
      const next = draft.id ? saved.map((row) => row.id === draft.id ? entry : row) : [entry, ...saved];
      if (!saveToStorage(PERSONAL_STORAGE_KEY, next)) throw new Error('Could not save on this device. Nothing changed.');
      setRows(next);
      changeMonth(entry.date.slice(0, 7));
      setAllDates(false);
      setQuery('');
      setDraft(null);
      setError('');
      setNotice(draft.id ? 'Personal expense updated.' : 'Personal expense added. Grocery records were not changed.');
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Could not save this expense.');
    }
  }

  function removeManualExpense(row) {
    if (row.details?.source !== 'manual' || !window.confirm('Delete this personal expense?')) return;
    const saved = loadFromStorage(PERSONAL_STORAGE_KEY, []);
    if (!Array.isArray(saved)) {
      setError('The personal ledger couldn’t be read. Nothing changed.');
      return;
    }
    const next = saved.filter((item) => item.id !== row.id);
    if (!saveToStorage(PERSONAL_STORAGE_KEY, next)) {
      setError('Could not delete from this browser. Nothing changed.');
      return;
    }
    setRows(next);
    if (draft?.id === row.id) setDraft(null);
    setNotice('Personal expense deleted.');
  }

  async function copySummary() {
    const lines = [
      `Personal spending | ${month} | SGD`,
      `Spending: ${money(current.expense)}; income recorded in export: ${money(current.income)}`,
      ...(previous.count ? [`Previous month (${priorMonth(month)}): ${money(previous.expense)} spending`] : []),
      ...current.categories.map(([name, cents]) => `${name}: ${money(cents)}`),
      'Personal records only. Transfers excluded. No helper groceries or subscription forecast added.'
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
          <h2 id="personal-title">{isDashboard ? 'Personal Dashboard' : 'Personal Transactions'}</h2>
          <p>{isDashboard ? 'Review monthly personal spending in SGD.' : 'Browse individual records or import your Spendee history.'}</p>
        </div>
        <div className="personal-actions">
          <button className="btn btn-primary" type="button" onClick={() => openExpense()}>+ Add expense</button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Reading CSV…' : 'Choose Spendee CSV'}
          </button>
        </div>
        <input ref={input} type="file" accept=".csv,text/csv" onChange={openCSV} hidden aria-label="Spendee CSV file" />
      </div>
      <p className="personal-muted">Personal records are saved in this browser only. They do not sync to Firebase or go to an AI service. Import on your phone to see them there. Keep the original CSV as your backup.</p>
      {error && <p role="alert" className="personal-error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {draft && (
        <ExpenseEntrySheet
          draft={draft} categories={categoryChoices} wallets={walletChoices} error={draftError}
          onChange={setDraft} onClose={() => setDraft(null)} onSave={saveExpense}
        />
      )}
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
      {isDashboard && !!rows.length && <>
        <div className="personal-actions">
          <label>Month <select value={month} onChange={(e) => changeMonth(e.target.value)}>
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
          {current.categories.map(([name, cents]) => (
            <li key={name}>
              <button type="button" className="personal-category-link" onClick={() => {
                setAllDates(false); setCategory(name); setQuery(''); setVisibleCount(PAGE_SIZE);
                onNavigate('personal-transactions');
              }}>{name}</button>
              <strong>{money(cents)}</strong>
            </li>
          ))}
        </ul>
        {!current.count && <p className="personal-muted">No personal records for this month. Pick another month to see older spending.</p>}
        <p className="personal-muted">Incomplete months can look lower. Transfers, helper groceries and upcoming subscriptions are not added to personal spending.</p>
        {recent.length > 0 && <>
          <h3>Recent transactions this month</h3>
          <ul className="personal-categories">
            {recent.map((row) => (
              <li key={row.id}>
                <span>{row.details?.note || row.category} <small className="personal-muted">{row.date}</small></span>
                <strong>{money(row.details?.signedCents ?? (row.type === 'expense' ? -row.cents : row.cents))}</strong>
              </li>
            ))}
          </ul>
        </>}
        <div className="personal-actions">
          <button className="btn btn-secondary" onClick={() => {
            setAllDates(true); setCategory(''); setQuery(''); setVisibleCount(PAGE_SIZE);
            onNavigate('personal-transactions');
          }}>View personal transactions</button>
        </div>
      </>}
      {!isDashboard && !!rows.length && <>
        <h3>Individual records</h3>
        {missingDetails && <p className="personal-muted">Re-import your original CSV to fill in notes, time, wallet and labels for older imports without adding duplicate rows.</p>}
        <div className="personal-actions personal-filters">
          <label><input type="checkbox" checked={allDates} onChange={(e) => {
            setAllDates(e.target.checked); setCategory(''); setVisibleCount(PAGE_SIZE);
          }} /> All dates</label>
          {!allDates && <label>Month <select value={month} onChange={(e) => changeMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select></label>}
          <label>Category <select value={category} onChange={(e) => { setCategory(e.target.value); setVisibleCount(PAGE_SIZE); }}>
            <option value="">All categories</option>
            {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select></label>
          <label>Search records <input type="search" value={query} placeholder="Notes, wallet or category" onChange={(e) => {
            setQuery(e.target.value); setVisibleCount(PAGE_SIZE);
          }} /></label>
        </div>
        <p className="personal-muted">{matching.length} matching {matching.length === 1 ? 'record' : 'records'}</p>
        {matching.slice(0, visibleCount).map((row) => {
          const d = row.details;
          const signed = d?.signedCents ?? (row.type === 'expense' ? -row.cents : row.cents);
          return (
            <details key={row.id} className="personal-record">
              <summary>
                <span><strong>{d?.note || row.category}</strong><small>{row.date} · {row.category} · {row.type}</small></span>
                <strong>{money(signed)}</strong>
              </summary>
              <dl>
                <dt>Date and time (SG)</dt><dd>{row.date}{d?.time ? ' · ' + recordTime.format(new Date(d.time)) : ''}</dd>
                <dt>Type</dt><dd>{row.type}</dd>
                <dt>Category</dt><dd>{row.category}</dd>
                <dt>Amount</dt><dd>{money(signed)} {d?.currency ?? 'SGD'}</dd>
                {d?.wallet && <><dt>Wallet</dt><dd>{d.wallet}</dd></>}
                {d?.note && <><dt>Note</dt><dd>{d.note}</dd></>}
                {d?.labels && <><dt>Labels</dt><dd>{d.labels}</dd></>}
                {d?.author && <><dt>Author</dt><dd>{d.author}</dd></>}
              </dl>
              {d?.source === 'manual' && <div className="personal-actions personal-record-actions">
                <button className="btn btn-secondary" type="button" onClick={() => {
                  openExpense(row);
                  document.getElementById('personal-title')?.scrollIntoView({ block: 'start' });
                }}>Edit</button>
                <button className="btn btn-secondary" type="button" onClick={() => removeManualExpense(row)}>Delete</button>
              </div>}
            </details>
          );
        })}
        {matching.length > visibleCount && <button className="btn btn-secondary" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>Show more records</button>}
      </>}
      {!rows.length && !preview && <p>No personal records on this device yet. Choose Spendee CSV to bring in your history, or add your first expense.</p>}
    </section>
  );
}
