import test from 'node:test';
import assert from 'node:assert/strict';
import { checkHistory, combine, fromBackup, initial, restorePlan, version, viewOf } from '../src/sync/personal.js';

const purchase = { id: 'manual-1', type: 'expense', date: '2026-12-17', category: 'Food', cents: 500 };
const detailed = { ...purchase, details: { source: 'manual', note: 'Lunch' } };

test('first merge is repeatable, preserves unique IDs and enriches summary-only records', async () => {
  const a = await initial([purchase, { ...purchase, id: '2' }]);
  const b = await initial([detailed, { ...purchase, id: '3' }]);
  for (const merged of [combine(a,b,a), combine(b,a,b)]) {
    const { rows, conflicts } = viewOf(merged);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows.find(x => x.id === detailed.id), detailed);
    assert.equal(conflicts.length, 0);
  }
});

test('key ordering does not create duplicate revisions', async () => {
  const [a,b] = await initial([detailed, Object.fromEntries(Object.entries(detailed).reverse())]);
  assert.equal(a.key, b.key);
});

test('interrupted migration can restart with either device first', async () => {
  const all = await initial(Array.from({length: 505}, (_,i) => ({...purchase, id:String(i)})));
  const first = combine(all.slice(0,100), all.slice(400));
  const retry = combine(first, all, first);
  assert.equal(viewOf(retry).rows.length, 505);
  assert.deepEqual(restorePlan(retry, all), []);
});

test('unrelated edits survive, conflicting versions count once until resolved', async () => {
  const base = await version(detailed);
  const a = await version({...detailed,cents:530}, [base.key]);
  const b = await version({...detailed,cents:570}, [base.key]);
  const left = viewOf([base,a,b]), right = viewOf([b,base,a]);
  assert.deepEqual(left.rows, right.rows);
  assert.equal(left.rows.length,1);
  assert.equal(left.conflicts[0].length,2);
  const resolved = await version(a.row,[a.key,b.key]);
  assert.deepEqual(viewOf([base,b,resolved,a]).rows,[a.row]);
  assert.equal(viewOf([base,b,resolved,a]).conflicts.length,0);
});

test('stale backups cannot resurrect deletions, concurrent edits survive deletion', async () => {
  const base = await version(detailed);
  const deleted = await version(detailed,[base.key],true);
  const edited = await version({...detailed,cents:510},[base.key]);
  assert.deepEqual(viewOf(combine([deleted],[base])).rows,[]);
  assert.deepEqual(restorePlan([base,deleted],[base]),[]);
  assert.deepEqual(restorePlan([base],[base,deleted]),[]);
  const review = viewOf([base,deleted,edited]);
  assert.deepEqual(review.rows,[edited.row]);
  assert.equal(review.conflicts.length,1);
});

test('a full backup restores history to an empty browser and never replaces an existing ID', async () => {
  const base = await version(detailed);
  const edit = await version({...detailed,cents:300},[base.key]);
  const data = {personalHistory:[base,edit],personalExpenses:[edit.row]};
  const restored = await fromBackup(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(restorePlan([],restored),[base,edit]);
  assert.deepEqual(restorePlan([base],restored),[]);
  await assert.rejects(fromBackup({...data,personalExpenses:[]}));
  await assert.rejects(checkHistory([{...base,deleted:true}]));
  await assert.rejects(initial([{...purchase,cents:'invalid'}]));
});

test('identical manual purchases with different IDs stay distinct and are flagged', async () => {
  const { possibleRepeats } = await import('../src/sync/personal.js');
  const {rows} = viewOf(await initial([detailed, {...detailed, id:'other'}, {...detailed, id:'third', cents:200}]));
  assert.equal(rows.length,3);
  assert.deepEqual([...possibleRepeats(rows)], [detailed.id,'other']);
});
