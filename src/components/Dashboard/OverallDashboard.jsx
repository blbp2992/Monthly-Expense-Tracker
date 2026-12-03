import React from 'react';
import { ShoppingBasket, Wallet } from 'lucide-react';
import { useExpense } from '../../context/ExpenseContext';
import { formatCurrency, getMonthName } from '../../utils/formatters';
import { loadFromStorage } from '../../utils/storage';
import { personalMonthSummary, PERSONAL_STORAGE_KEY } from '../../utils/spendeeImport';

export function OverallDashboard() {
  const { selectedMonth, selectedYear, monthlyMetrics, currency, setActiveTab } = useExpense();
  const stored = loadFromStorage(PERSONAL_STORAGE_KEY, []);
  const personal = personalMonthSummary(Array.isArray(stored) ? stored : [], `${selectedYear}-${selectedMonth}`);
  return (
    <section className="glass-panel overall-view" aria-labelledby="overall-title">
      <div className="ledger-heading">
        <h2 id="overall-title">Overall Dashboard</h2>
        <p>{getMonthName(selectedMonth)} {selectedYear}</p>
      </div>
      <div className="overall-ledgers">
        <button className="overall-ledger overall-groceries" onClick={() => setActiveTab('groceries')}>
          <ShoppingBasket size={20} aria-hidden="true" />
          <span>Helper groceries</span>
          <strong>{formatCurrency(monthlyMetrics.totalExpenses, currency.code, currency.symbol)}</strong>
          <small>Groceries Dashboard</small>
        </button>
        <button className="overall-ledger overall-personal" onClick={() => setActiveTab('personal-dashboard')}>
          <Wallet size={20} aria-hidden="true" />
          <span>Personal spending</span>
          <strong>{personal.count ? formatCurrency(personal.expense / 100, 'SGD', 'S$') : 'No records'}</strong>
          <small>Personal Dashboard</small>
        </button>
      </div>
      <p className="overall-note">These are separate ledgers, not a combined total. Personal totals only include records on this device.</p>
    </section>
  );
}
