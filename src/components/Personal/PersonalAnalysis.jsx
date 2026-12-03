import React from 'react';
import { personalAnalysis } from '../../utils/personalAnalysis';
import { getMonthName } from '../../utils/formatters';

const currency = new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' });
const money = (cents) => currency.format(cents / 100);
const signedMoney = (cents) => cents > 0 ? '+' + money(cents) : money(cents);
function monthLabel(month) {
  const [year, number] = month.split('-');
  return `${getMonthName(number)} ${year}`;
}

export function PersonalAnalysis({ rows, month }) {
  const { history, current, previous, change, categories } = personalAnalysis(rows, month);
  if (!rows.length) return <p>No personal records on this device yet. Use Add Transaction to get started.</p>;
  const peak = Math.max(1, ...history.map((period) => period.expense));
  return (
    <div className="personal-analysis">
      <section className="personal-breakdown">
        <h3>Six-month spending trend</h3>
        <ul className="personal-categories personal-bars" aria-label="Spending by month">
          {history.slice().reverse().map((period) => (
            <li key={period.month}>
              <span>{monthLabel(period.month)}{period.month === month && <small className="personal-muted"> · Selected</small>}</span>
              <strong>{period.count ? money(period.expense) : 'No records'}</strong>
              {period.count > 0 && <div className="personal-bar-track" aria-hidden="true">
                <div style={{ width: `${period.expense / peak * 100}%` }} />
              </div>}
            </li>
          ))}
        </ul>
      </section>
      <section className="personal-breakdown">
        <h3>What changed vs. {monthLabel(previous.month)}</h3>
        {change !== null ? <p className="personal-muted">
          {change === 0 ? 'Total spending was unchanged.' : `Total spending was ${money(Math.abs(change))} ${change > 0 ? 'higher' : 'lower'}.`}
        </p> : <p className="personal-muted">A month-to-month comparison needs records in both months.</p>}
        {(change !== null || current.count > 0) && <ul className="personal-categories">
          {categories.filter((item) => change !== null ? item.change !== 0 : item.current > 0).map((item) => (
            <li key={item.category}>
              <span>{item.category}</span>
              <strong>{item.change === null ? money(item.current) : signedMoney(item.change)}</strong>
            </li>
          ))}
        </ul>}
      </section>
      <p className="personal-muted">Personal expenses only. Income, transfers and groceries are not counted. Incomplete months can look lower.</p>
    </div>
  );
}
