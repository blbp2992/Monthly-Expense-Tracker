import React from 'react';
import { useExpense } from '../context/ExpenseContext';
import {
  LayoutDashboard,
  Receipt,
  Tags,
  ShoppingBasket,
  List,
  TrendingUp,
  Wallet,
  Settings
} from 'lucide-react';

export const Navigation = () => {
  const { activeTab, setActiveTab } = useExpense();

  const navItems = [
    { id: 'dashboard', label: 'Overall Dashboard', icon: LayoutDashboard },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'categories', label: 'Categories', icon: Tags },
    { id: 'analytics', label: 'Deep Analysis', icon: TrendingUp },
    { id: 'groceries', label: 'Groceries Dashboard', icon: ShoppingBasket },
    { id: 'transactions', label: 'Groceries Transactions', icon: Receipt },
    { id: 'personal-dashboard', label: 'Personal Dashboard', icon: Wallet },
    { id: 'personal-transactions', label: 'Personal Transactions', icon: List }
  ];

  return (
    <nav className="nav-bar" aria-label="Expense tracker views">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id || (item.id === 'groceries' && ['budgets', 'subscriptions'].includes(activeTab));
        return (
          <button
            key={item.id}
            className={`nav-tab ${isActive ? 'active' : ''}`}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => setActiveTab(item.id)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
