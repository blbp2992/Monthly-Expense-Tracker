import Papa from 'papaparse';

export const PERSONAL_STORAGE_KEY = 'personal_spendee_v1';
export const MAX_SPENDEE_BYTES = 5 * 1024 * 1024;
const required = ['Date', 'Wallet', 'Type', 'Category name', 'Amount', 'Currency'];
const sg = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function singaporeDate(date = new Date()) {
  const parts = Object.fromEntries(sg.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function singaporeMonth(date = new Date()) {
  return singaporeDate(date).slice(0, 7);
}

export function priorMonth(month) {
  const [year, m] = month.split('-').map(Number);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, '0')}`;
}

async function hash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function parseSpendeeCSV(csv) {
  const result = Papa.parse(csv.replace(/^\uFEFF/, ''), {
    header: true, skipEmptyLines: 'greedy', transformHeader: (x) => x.trim()
  });
  if (result.errors.length || Object.keys(result.meta.renamedHeaders ?? {}).length) {
    throw new Error('This CSV has invalid rows or repeated columns. Nothing was imported.');
  }
  if (!required.every((key) => result.meta.fields?.includes(key))) {
    throw new Error('Choose a Spendee transaction CSV that includes Date, Wallet, Type, Category name, Amount, and Currency.');
  }
  const seen = new Map();
  return Promise.all(result.data.map(async (row, index) => {
    const type = String(row.Type).trim().toLowerCase();
    const currency = String(row.Currency).trim().toUpperCase();
    const input = String(row.Date).trim();
    const amount = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(row.Amount).trim());
    const parseDate = new Date(input);
    if (!['expense', 'income', 'transfer'].includes(type) || currency !== 'SGD' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(input) ||
        !Number.isFinite(parseDate.getTime()) || !amount || /[^0]/.test((amount[3] ?? '').slice(2))) {
      throw new Error(`CSV record ${index + 1} isn't a supported SGD transaction. Nothing was imported.`);
    }
    const [year, month, day] = input.slice(0, 10).split('-').map(Number);
    const calendar = new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
    if (calendar !== input.slice(0, 10)) {
      throw new Error(`CSV record ${index + 1} has an invalid date. Nothing was imported.`);
    }
    const cents = Number(amount[2]) * 100 + Number((amount[3] ?? '').slice(0, 2).padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || (type === 'expense' && amount[1] !== '-' && cents !== 0) ||
        (type === 'income' && amount[1] === '-')) {
      throw new Error(`CSV record ${index + 1} has an unexpected amount or sign. Nothing was imported.`);
    }
    const time = parseDate.toISOString();
    const date = singaporeDate(parseDate);
    const wallet = String(row.Wallet).trim();
    const category = String(row['Category name']).trim() || 'Uncategorised';
    const signature = JSON.stringify([time, wallet, type, category, cents, currency, (row.Note ?? '').trim()]);
    const occurrence = (seen.get(signature) ?? 0) + 1;
    seen.set(signature, occurrence);
    return {
      id: await hash(`${signature}:${occurrence}`), date, type, category, cents,
      details: {
        time, wallet, currency, signedCents: amount[1] === '-' ? -cents : cents,
        note: String(row.Note ?? '').trim(), labels: String(row.Labels ?? '').trim(),
        author: String(row.Author ?? '').trim()
      }
    };
  }));
}

export function newSpendeeRows(existing, incoming) {
  const seen = new Set(existing.map(({ id }) => id));
  return incoming.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

// Existing exports used the same IDs, but stored only spending summary fields.
export function planSpendeeImport(existing, incoming) {
  const additions = newSpendeeRows(existing, incoming);
  const incomingById = new Map(incoming.map((row) => [row.id, row]));
  let enriched = 0;
  const retained = existing.map((row) => {
    const details = incomingById.get(row.id)?.details;
    if (!details || row.details) return row;
    enriched += 1;
    return { ...row, details };
  });
  return { rows: [...retained, ...additions], added: additions.length, enriched };
}

export function createPersonalExpense({ amount, date, category, wallet = '', note = '', labels = '' }, id = null) {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(amount).trim());
  const cents = m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : 0;
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('Enter an amount greater than zero, with up to two decimal places.');
  const cleanDate = String(date).trim();
  const parsed = new Date(cleanDate + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== cleanDate) throw new Error('Choose a valid date.');
  const cat = String(category).trim();
  if (!cat || cat.length > 80) throw new Error('Choose or enter a category of up to 80 characters.');
  return {
    id: id ?? `manual-${globalThis.crypto.randomUUID()}`, date: cleanDate, category: cat,
    type: 'expense', cents,
    details: { time: null, currency: 'SGD', signedCents: -cents, wallet: String(wallet).trim(),
      note: String(note).trim(), labels: String(labels).trim(), author: '', source: 'manual' }
  };
}

export function filterPersonalRecords(rows, { month, category = '', query = '' }) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (month && !row.date.startsWith(month + '-')) return false;
    if (category && row.category !== category) return false;
    if (!terms.length) return true;
    const d = row.details;
    const searchable = [row.date, row.category, row.type, d?.wallet, d?.note, d?.labels, d?.author]
      .filter(Boolean).join(' ').toLowerCase();
    return terms.every((term) => searchable.includes(term));
  }).sort((a, b) => b.date.localeCompare(a.date) ||
    (b.details?.time ?? '').localeCompare(a.details?.time ?? ''));
}

export function personalMonthSummary(rows, month) {
  const categories = new Map();
  let expense = 0;
  let income = 0;
  let count = 0;
  for (const row of rows) {
    if (!row.date.startsWith(month + '-') || row.type === 'transfer') continue;
    count += 1;
    if (row.type === 'income') {
      income += row.cents;
      continue;
    }
    expense += row.cents;
    categories.set(row.category, (categories.get(row.category) ?? 0) + row.cents);
  }
  return {
    expense, income, count,
    categories: [...categories].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  };
}
