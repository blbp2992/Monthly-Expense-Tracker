import test from 'node:test';
import assert from 'node:assert/strict';
import { personalAnalysis } from '../src/utils/personalAnalysis.js';

const row = (date, category, cents, type = 'expense') => ({ date, category, cents, type });

test('personal analysis measures category changes across year boundaries without counting income or transfers', () => {
  const result = personalAnalysis([
    row('2025-12-08', 'Food', 1400), row('2025-12-20', 'Shopping', 900),
    row('2026-01-10', 'Food', 600), row('2026-01-11', 'Travel', 1600),
    row('2026-01-11', 'Income', 10000, 'income'), row('2026-01-11', 'Transfer', 500, 'transfer')
  ], '2026-01');
  assert.equal(result.change, -100);
  assert.equal(result.history.at(-1).month, '2025-08');
  assert.deepEqual(result.categories.map(({ category, change }) => [category, change]), [
    ['Travel', 1600], ['Shopping', -900], ['Food', -800]
  ]);
});

test('a missing comparison month is not treated as zero spending', () => {
  const result = personalAnalysis([row('2026-01-10', 'Food', 600)], '2026-01');
  assert.equal(result.change, null);
  assert.deepEqual(result.categories, [{ category: 'Food', current: 600, change: null }]);
});
