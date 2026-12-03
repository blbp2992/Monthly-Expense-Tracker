import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonalExpense, filterPersonalRecords, newSpendeeRows, parseSpendeeCSV, personalMonthSummary, planSpendeeImport, priorMonth, singaporeMonth, PERSONAL_STORAGE_KEY } from '../src/utils/spendeeImport.js';

const head = 'Date,Wallet,Type,Category name,Amount,Currency,Note,Labels,Author\n';
const expense = '2026-10-31T18:30:00+00:00,Test Cash,Expense,Food,-1.23000000,SGD,"a, b",,sample';
const income = '2026-11-01T12:00:00+00:00,Test Cash,Income,Refund,2,SGD,,,sample';
const transfer = '2026-11-02T12:00:00+00:00,Test Cash,Transfer,Transfer,-30,SGD,,,sample';
test('reads SGD using Singapore dates and exact cents; retains local detail fields', async () => {
  const rows = await parseSpendeeCSV('\uFEFF' + head + [expense, income, transfer].join('\n'));
  assert.equal(rows[0].date,'2026-11-01');
  assert.equal(rows[0].details.note, 'a, b');
  assert.equal(rows[0].details.wallet, 'Test Cash');
  assert.equal(rows[0].details.signedCents, -123);
  assert.deepEqual(personalMonthSummary(rows,'2026-11'),{expense:123,income:200,count:2,categories:[['Food',123]]});
  assert.equal(personalMonthSummary(rows,'2026-10').count,0);
  assert.equal(singaporeMonth(new Date('2026-10-31T18:00Z')),'2026-11');
  assert.equal(priorMonth('2026-01'),'2025-12');
  assert.notEqual(PERSONAL_STORAGE_KEY,'transactions');
});
test('retains legitimate identical rows in a file but skips repeat imports', async () => {
  const file = head + [expense, expense, income].join('\n');
  const rows = await parseSpendeeCSV(file);
  assert.notEqual(rows[0].id,rows[1].id);
  assert.equal(newSpendeeRows(rows,await parseSpendeeCSV(file)).length,0);
  assert.deepEqual(newSpendeeRows(rows.slice(0,1),rows),rows.slice(1));
});
test('rejects mixed currencies, invalid dates, signs, extra columns and missing headers', async () => {
  for (const bad of [
    head+expense.replace('SGD','USD'),
    head+expense.replace('10-31','11-31'),
    head+expense.replace('-1.23','1.23'),
    head+expense.replace('-1.23000000','-1.23000100'),
    head+expense+',extra',
    'Date,Amount\n2026-11-01,1'
  ]) await assert.rejects(parseSpendeeCSV(bad));
});
test('restores detailed fields in a legacy import without adding duplicates', async () => {
  const incoming = await parseSpendeeCSV(head + [expense, income, transfer].join('\n'));
  const legacy = incoming.map(({ details, ...row }) => row);
  const first = planSpendeeImport(legacy, incoming);
  assert.equal(first.added, 0);
  assert.equal(first.enriched, 3);
  assert.deepEqual(first.rows, incoming);
  assert.equal(planSpendeeImport(first.rows, incoming).enriched, 0);
  assert.deepEqual(filterPersonalRecords(first.rows, {month:'2026-11', category:'Food', query:'test a,'}), [incoming[0]]);
  assert.equal(filterPersonalRecords(first.rows, {month:'2026-10'}).length, 0);
  assert.equal(filterPersonalRecords(first.rows, {month:''}).length, 3);
  assert.deepEqual(personalMonthSummary(legacy,'2026-11'),personalMonthSummary(first.rows,'2026-11'));
});
test('manual personal records are distinct, validate amounts and dates, and update the same ID', () => {
  const draft = { amount:'4,20', date:'2026-12-03', category:' Dining ', wallet:'Cash', note:'Example lunch' };
  const record = createPersonalExpense(draft);
  assert.match(record.id,/^manual-/);
  assert.equal(record.cents,420);
  assert.equal(record.details.signedCents,-420);
  assert.equal(record.details.source,'manual');
  assert.equal(record.category,'Dining');
  assert.equal(createPersonalExpense({...draft,amount:'4.50'},record.id).id,record.id);
  for (const change of [{amount:'0'},{amount:'1.234'},{date:'2026-02-30'},{category:' '}]) {
    assert.throws(() => createPersonalExpense({...draft,...change}));
  }
});
