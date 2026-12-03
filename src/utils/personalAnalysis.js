import { personalMonthSummary, priorMonth } from './spendeeImport.js';

export function personalAnalysis(rows, month) {
  const history = [];
  for (let period = month; history.length < 6; period = priorMonth(period)) {
    history.push({ month: period, ...personalMonthSummary(rows, period) });
  }
  const [current, previous] = history;
  // No records is unknown, not measured zero spending.
  const change = current.count && previous.count ? current.expense - previous.expense : null;
  const now = new Map(current.categories);
  const then = new Map(previous.categories);
  const categories = [...new Set([...now.keys(), ...then.keys()])].map((category) => ({
    category,
    current: now.get(category) ?? 0,
    change: change === null ? null : (now.get(category) ?? 0) - (then.get(category) ?? 0)
  })).sort((a, b) => a.change === null ? b.current - a.current : Math.abs(b.change) - Math.abs(a.change));
  return { history, current, previous, change, categories };
}
