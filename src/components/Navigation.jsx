import React from 'react';
import { useExpense } from '../context/ExpenseContext';
import {
  LayoutDashboard,
  Target,
  Tags,
  ShoppingBasket,
  ChartNoAxesCombined,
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
    { id: 'budgets', label: 'Budgets & Bills', icon: Target },
    { id: 'groceries', label: 'Groceries Dashboard', icon: ShoppingBasket },
    { id: 'analytics', label: 'Groceries Analysis', icon: TrendingUp },
    { id: 'personal-dashboard', label: 'Personal Dashboard', icon: Wallet },
    { id: 'personal-analysis', label: 'Personal Analysis', icon: ChartNoAxesCombined }
  ];

  return (
    <nav className="nav-bar" aria-label="Expense tracker views">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id || (item.id === 'groceries' && activeTab === 'transactions') ||
          (item.id === 'budgets' && activeTab === 'subscriptions') ||
          (item.id === 'personal-dashboard' && activeTab === 'personal-transactions');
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
