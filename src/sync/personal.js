// Immutable versions. Concurrent changes share an ID but have different hashes.
// Only an explicit edit or deletion supersedes earlier versions.
const canonical = x => x && typeof x === 'object'
  ? Array.isArray(x) ? x.map(canonical) : Object.fromEntries(Object.keys(x).sort().map(k => [k, canonical(x[k])]))
  : x;
const json = x => JSON.stringify(canonical(x));
const validKey = key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);

function validate(row) {
  const d = row?.details;
  if (!row || typeof row.id !== 'string' || !row.id ||
      !['income','expense','transfer'].includes(row.type) ||
      typeof row.category !== 'string' || typeof row.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) ||
      !Number.isSafeInteger(row.cents) || row.cents < 0 ||
      (d != null && (typeof d !== 'object' || Array.isArray(d) ||
        ['wallet','note','labels','author','source','currency','time'].some(k => d[k] != null && typeof d[k] !== 'string') ||
        (d.time && !Number.isFinite(Date.parse(d.time)))))) {
    throw Error('Invalid personal record. Check the original file before continuing.');
  }
}

export async function version(row, parents = [], deleted = false) {
  validate(row);
  if (!Array.isArray(parents) || !parents.every(validKey) || typeof deleted !== 'boolean') throw Error('Invalid version.');
  const data = { row, parents: [...parents].sort(), deleted };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json(data)));
  const key = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
  return { ...data, key };
}

export async function checkHistory(history) {
  if (!Array.isArray(history)) throw Error('Missing personal history.');
  await Promise.all(history.map(async v => {
    if ((await version(v.row, v.parents, v.deleted)).key !== v.key) throw Error('Damaged personal history.');
  }));
  return history;
}

export async function initial(rows) {
  if (!Array.isArray(rows)) throw Error('Unreadable personal ledger.');
  return Promise.all(rows.map(row => version(row)));
}

export function combine(...groups) {
  return [...new Map(groups.flat().map(v => [v.key, v])).values()];
}

export function viewOf(history) {
  const superseded = new Set(history.flatMap(v => v.parents));
  const heads = new Map();
  for (const v of history) {
    if (superseded.has(v.key)) continue;
    if (!heads.has(v.row.id)) heads.set(v.row.id, []);
    heads.get(v.row.id).push(v);
  }
  const rows = [], conflicts = [];
  for (const choices of heads.values()) {
    // Prefer a live, detailed version. Never sum two versions of one purchase.
    choices.sort((a,b) => Number(a.deleted) - Number(b.deleted) ||
      Number(!!b.row.details) - Number(!!a.row.details) || a.key.localeCompare(b.key));
    const first = choices[0];
    if (first.deleted) continue;
    rows.push(first.row);
    const { details, ...summary } = first.row;
    if (choices.some(v => v.deleted || (json(v.row) !== json(first.row) &&
        (v.row.details || json(v.row) !== json(summary))))) conflicts.push(choices);
  }
  return { heads, rows, conflicts };
}

// Backups are additive. An old backup must never undo a later edit or deletion.
export async function fromBackup(data) {
  const roots = await initial(data.personalExpenses);
  if (!('personalHistory' in data)) return roots;
  const history = await checkHistory(data.personalHistory);
  const sorted = list => list.map(json).sort();
  if (json(sorted(viewOf(history).rows)) !== json(sorted(data.personalExpenses))) throw Error('Backup totals do not match its history.');
  return history;
}

export function restorePlan(existing, incoming) {
  // Restore whole histories for missing IDs. Never overwrite a live row.
  const active = viewOf(existing).heads;
  const known = new Set(existing.map(v => v.key));
  return incoming.filter(v => !known.has(v.key) && !active.has(v.row.id));
}

// Separate manual entries may represent real repeated purchases. Flag exact
// matches for human review, never collapse them based on amount and date.
export function possibleRepeats(rows) {
  const byContent = new Map();
  for (const { id, ...record } of rows) {
    if (record.details?.source !== 'manual') continue;
    const signature = json(record);
    const group = byContent.get(signature) || [];
    group.push(id);
    byContent.set(signature, group);
  }
  return new Set([...byContent.values()].filter(group => group.length > 1).flat());
}
