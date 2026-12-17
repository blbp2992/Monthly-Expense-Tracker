import { usePersonal } from '../sync/usePersonal';
import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { DEFAULT_CATEGORIES, DEFAULT_CURRENCIES } from '../data/initialData';
import { loadFromStorage, saveToStorage } from '../utils/storage';
import { removeLegacyDemoData } from '../utils/demoCleanup';
import { useCloudSync } from '../sync/useCloudSync';
import { getDaysInMonth, getElapsedDaysInMonth } from '../utils/formatters';
import {
  getCategoryAllocations,
  getPrimaryCategoryId,
  normalizeItemName
} from '../utils/receiptCategories';

removeLegacyDemoData();

// Receipt photos/PDFs are no longer kept (they filled browser storage); only the
// scanned data is. Strips files saved by earlier versions or old backups.
const stripReceiptFiles = (transactions) =>
  transactions.map((tx) => {
    if (!tx.receiptImage && !tx.receiptPdf && !tx.receiptFileName) return tx;
    const { receiptImage, receiptPdf, receiptFileName, ...rest } = tx;
    return rest;
  });

// Expense totals per category; receipts are split across their item categories
const sumCategorySpend = (transactions) => {
  const spend = {};
  transactions.forEach((tx) => {
    if (tx.type !== 'expense') return;
    getCategoryAllocations(tx).forEach(({ categoryId, amount }) => {
      spend[categoryId] = (spend[categoryId] || 0) + amount;
    });
  });
  return spend;
};

const ExpenseContext = createContext();

export const ExpenseProvider = ({ children }) => {
  const now = new Date();
  const initialYear = now.getFullYear();
  const initialMonth = String(now.getMonth() + 1).padStart(2, '0');

  // Core Persisted States
  const [transactions, setTransactions] = useState(() =>
    stripReceiptFiles(loadFromStorage('transactions', []))
  );

  const [categories, setCategories] = useState(() => {
    const saved = loadFromStorage('categories', null);
    if (!saved) return DEFAULT_CATEGORIES;
    // Add built-in categories this device hasn't seen yet, without bringing back deleted ones
    const seenDefaults = new Set(loadFromStorage('seen_default_categories', []));
    const existingIds = new Set(saved.map((c) => c.id));
    const toAdd = DEFAULT_CATEGORIES.filter((c) => !existingIds.has(c.id) && !seenDefaults.has(c.id));
    return [...saved, ...toAdd];
  });

  useEffect(() => {
    saveToStorage('seen_default_categories', DEFAULT_CATEGORIES.map((c) => c.id));
  }, []);

  const [budgets, setBudgets] = useState(() =>
    loadFromStorage('budgets', {})
  );

  // Weekly budget; when set (> 0) it replaces the manual category budgets
  const [weeklyBudget, setWeeklyBudget] = useState(() =>
    loadFromStorage('weekly_budget', 0)
  );

  const [subscriptions, setSubscriptions] = useState(() =>
    loadFromStorage('subscriptions', [])
  );

  const [currency, setCurrency] = useState(() =>
    loadFromStorage('currency', DEFAULT_CURRENCIES[0])
  );

  const [theme, setTheme] = useState(() =>
    loadFromStorage('theme', 'dark')
  );

  const [geminiApiKey, setGeminiApiKey] = useState(() =>
    loadFromStorage('gemini_api_key', '')
  );

  // Categories the user assigned to receipt items, keyed by normalized item name
  const [itemCategoryMemory, setItemCategoryMemory] = useState(() =>
    loadFromStorage('item_category_memory', {})
  );

  // Active View & Filter Navigation States
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedYear, setSelectedYear] = useState(initialYear);

  // Search & Filter Criteria for Transactions View
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterType, setFilterType] = useState('all'); // all | expense | income
  const [filterPaymentMethod, setFilterPaymentMethod] = useState('all');
  const [sortBy, setSortBy] = useState('date-desc');

  // Interactive UI Modal States
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [receiptViewerTx, setReceiptViewerTx] = useState(null);
  const [isFileImportOpen, setIsFileImportOpen] = useState(false);

  // Toast Notification System
  const [toasts, setToasts] = useState([]);

  const addToast = (message, type = 'success') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Cloud sync across devices (active only when signed in)
  const cloud = useCloudSync(
    {
      transactions: { value: transactions, setValue: setTransactions },
      subscriptions: { value: subscriptions, setValue: setSubscriptions },
      categories: { value: categories, setValue: setCategories },
      budgets: { value: budgets, setValue: setBudgets },
      budgetSettings: { value: weeklyBudget, setValue: setWeeklyBudget },
      itemCategoryMemory: { value: itemCategoryMemory, setValue: setItemCategoryMemory },
      preferences: { value: currency, setValue: setCurrency }
    },
    addToast
  );

  const personal = usePersonal(cloud.cloudUser, cloud.cloudStatus === 'loading');

  // Sync to Storage
  useEffect(() => {
    if (!saveToStorage('transactions', transactions)) {
      addToast(
        'Browser storage is full — your latest transactions were NOT saved and will be lost on reload. Export a backup now.',
        'error'
      );
    }
  }, [transactions]);

  useEffect(() => {
    saveToStorage('categories', categories);
  }, [categories]);

  useEffect(() => {
    saveToStorage('budgets', budgets);
  }, [budgets]);

  useEffect(() => {
    saveToStorage('weekly_budget', weeklyBudget);
  }, [weeklyBudget]);

  useEffect(() => {
    saveToStorage('subscriptions', subscriptions);
  }, [subscriptions]);

  useEffect(() => {
    saveToStorage('currency', currency);
  }, [currency]);

  useEffect(() => {
    saveToStorage('gemini_api_key', geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    saveToStorage('item_category_memory', itemCategoryMemory);
  }, [itemCategoryMemory]);

  useEffect(() => {
    saveToStorage('theme', theme);
    document.body.className = theme === 'dark' ? 'dark-theme' : 'light-theme';
  }, [theme]);

  // Navigate Months
  const handlePrevMonth = () => {
    let m = Number(selectedMonth) - 1;
    let y = selectedYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    }
    setSelectedMonth(String(m).padStart(2, '0'));
    setSelectedYear(y);
  };

  const handleNextMonth = () => {
    let m = Number(selectedMonth) + 1;
    let y = selectedYear;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    setSelectedMonth(String(m).padStart(2, '0'));
    setSelectedYear(y);
  };

  // Filter transactions belonging to current selected Month and Year
  const currentMonthTransactions = useMemo(() => {
    const prefix = `${selectedYear}-${selectedMonth}`;
    return transactions.filter((t) => t.date && t.date.startsWith(prefix));
  }, [transactions, selectedYear, selectedMonth]);

  // Weekly Budget Plan — the month gets the weekly budget for every week that starts
  // in it, split across categories in proportion to last month's spending
  const budgetPlan = useMemo(() => {
    if (!(weeklyBudget > 0)) return null;
    const weeks = Math.ceil(getDaysInMonth(selectedYear, selectedMonth) / 7);
    const monthlyBudget = weeklyBudget * weeks;

    // Last month, or the latest of the 12 before it with any spending
    let reference = null;
    let y = Number(selectedYear);
    let m = Number(selectedMonth);
    for (let i = 0; i < 12 && !reference; i++) {
      m -= 1;
      if (m < 1) {
        m = 12;
        y -= 1;
      }
      const prefix = `${y}-${String(m).padStart(2, '0')}`;
      const spend = sumCategorySpend(transactions.filter((t) => t.date && t.date.startsWith(prefix)));
      const total = Object.values(spend).reduce((acc, amt) => acc + amt, 0);
      if (total > 0) reference = { year: y, month: m, spend, total };
    }

    const categoryBudgets = {};
    if (reference) {
      Object.entries(reference.spend).forEach(([categoryId, amount]) => {
        if (amount > 0) {
          categoryBudgets[categoryId] = Math.round((monthlyBudget * amount * 100) / reference.total) / 100;
        }
      });
    }

    return {
      weeks,
      monthlyBudget,
      referenceYear: reference?.year,
      referenceMonth: reference?.month,
      categoryBudgets
    };
  }, [weeklyBudget, transactions, selectedYear, selectedMonth]);

  // How many transactions and recurring bills use each category (a receipt counts once per category)
  const categoryUsage = useMemo(() => {
    const usage = {};
    const count = (id) => {
      if (id) usage[id] = (usage[id] || 0) + 1;
    };
    transactions.forEach((tx) => {
      const ids = new Set([tx.categoryId]);
      (tx.receiptItems || []).forEach((item) => ids.add(item.categoryId));
      ids.forEach(count);
    });
    subscriptions.forEach((sub) => count(sub.categoryId));
    return usage;
  }, [transactions, subscriptions]);

  // Category budgets in effect for the selected month
  const activeBudgets = budgetPlan ? budgetPlan.categoryBudgets : budgets;

  // Financial Metrics Calculation for Selected Month
  const monthlyMetrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpenses = 0;
    const categorySpendMap = sumCategorySpend(currentMonthTransactions);

    currentMonthTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        totalIncome += amt;
      } else if (tx.type === 'expense') {
        totalExpenses += amt;
      }
    });

    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100).toFixed(1) : 0;

    // Total Budget sum
    const totalBudget = budgetPlan
      ? budgetPlan.monthlyBudget
      : Object.values(budgets).reduce((acc, curr) => acc + (Number(curr) || 0), 0);
    const budgetRemaining = Math.max(0, totalBudget - totalExpenses);
    const budgetUsagePercent = totalBudget > 0 ? Math.min(100, Math.round((totalExpenses / totalBudget) * 100)) : 0;

    // Weekly Average Spend — partial weeks count as whole so one early shop isn't inflated
    const weeksCounted = Math.ceil(getElapsedDaysInMonth(selectedYear, selectedMonth) / 7);
    const weeklyAverage = totalExpenses / weeksCounted;

    return {
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate,
      categorySpendMap,
      totalBudget,
      budgetRemaining,
      budgetUsagePercent,
      weeksCounted,
      weeklyAverage
    };
  }, [currentMonthTransactions, budgets, budgetPlan, selectedYear, selectedMonth]);

  // Filtered and Sorted Transactions for List View
  const filteredTransactions = useMemo(() => {
    return currentMonthTransactions
      .filter((tx) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchDesc = (tx.description || '').toLowerCase().includes(q);
          const matchNote = (tx.notes || '').toLowerCase().includes(q);
          const matchCat = getCategoryAllocations(tx).some(({ categoryId }) => {
            const cat = categories.find((c) => c.id === categoryId);
            return cat && cat.name.toLowerCase().includes(q);
          });
          // Also search itemized names if available
          const matchItems = tx.receiptItems && tx.receiptItems.some((item) => item.name.toLowerCase().includes(q));
          if (!matchDesc && !matchNote && !matchCat && !matchItems) return false;
        }

        if (
          filterCategory !== 'all' &&
          !getCategoryAllocations(tx).some(({ categoryId }) => categoryId === filterCategory)
        ) {
          return false;
        }

        if (filterType !== 'all' && tx.type !== filterType) {
          return false;
        }

        if (filterPaymentMethod !== 'all' && tx.paymentMethod !== filterPaymentMethod) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc') return new Date(b.date) - new Date(a.date);
        if (sortBy === 'date-asc') return new Date(a.date) - new Date(b.date);
        if (sortBy === 'amount-desc') return b.amount - a.amount;
        if (sortBy === 'amount-asc') return a.amount - b.amount;
        return 0;
      });
  }, [
    currentMonthTransactions,
    searchQuery,
    filterCategory,
    filterType,
    filterPaymentMethod,
    sortBy,
    categories
  ]);

  // Transaction CRUD Actions
  const addTransaction = (newTx) => {
    const transaction = {
      ...newTx,
      id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      amount: parseFloat(newTx.amount) || 0
    };
    setTransactions((prev) => [transaction, ...prev]);
    addToast(`Added ${transaction.type === 'income' ? 'income' : 'expense'}: ${transaction.description}`);
    return transaction;
  };

  const addBatchTransactions = (txList, customToastMsg) => {
    const formatted = txList.map((t, idx) => ({
      ...t,
      id: `tx-${Date.now() + idx}-${Math.random().toString(36).substring(2, 6)}`,
      amount: parseFloat(t.amount) || 0
    }));
    setTransactions((prev) => [...formatted, ...prev]);
    addToast(customToastMsg || `Logged ${formatted.length} itemized expenses!`);
  };

  const importTransactionsFromFile = (txList, jumpToDate = true) => {
    if (!txList || txList.length === 0) return;
    const formatted = txList.map((t, idx) => ({
      id: `tx-${Date.now() + idx}-${Math.random().toString(36).substring(2, 6)}`,
      type: t.type || 'expense',
      amount: parseFloat(t.amount) || 0,
      categoryId: t.categoryId || 'cat_groceries',
      date: t.date,
      paymentMethod: t.paymentMethod || 'credit_card',
      description: t.description || 'Imported Transaction',
      notes: t.notes || ''
    }));

    setTransactions((prev) => [...formatted, ...prev]);

    // If jumpToDate, jump to the month of the latest transaction in the batch
    if (jumpToDate && formatted.length > 0) {
      const sortedDates = [...formatted].map((t) => t.date).filter(Boolean).sort();
      if (sortedDates.length > 0) {
        const latest = sortedDates[sortedDates.length - 1];
        const [y, m] = latest.split('-');
        if (y && m) {
          setSelectedYear(Number(y));
          setSelectedMonth(m);
        }
      }
    }

    addToast(`Successfully imported ${formatted.length} transactions!`, 'success');
  };

  const updateTransaction = (id, updatedData) => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === id ? { ...tx, ...updatedData, amount: parseFloat(updatedData.amount) || 0 } : tx))
    );
    addToast('Transaction updated successfully');
  };

  const deleteTransaction = (id) => {
    const txToDelete = transactions.find((t) => t.id === id);
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
    addToast(`Deleted "${txToDelete?.description || 'Transaction'}"`, 'info');
  };

  const duplicateTransaction = (id) => {
    const txToDup = transactions.find((t) => t.id === id);
    if (!txToDup) return;
    const duplicated = {
      ...txToDup,
      id: `tx-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      description: `${txToDup.description} (Copy)`
    };
    setTransactions((prev) => [duplicated, ...prev]);
    addToast(`Duplicated "${txToDup.description}"`);
  };

  // Budget Management Actions
  const updateCategoryBudget = (categoryId, amount) => {
    setBudgets((prev) => ({
      ...prev,
      [categoryId]: Math.max(0, parseFloat(amount) || 0)
    }));
    addToast('Budget target updated');
  };

  const updateWeeklyBudget = (amount) => {
    const value = Math.max(0, parseFloat(amount) || 0);
    setWeeklyBudget(value);
    addToast(value > 0 ? 'Weekly budget updated' : 'Weekly budget turned off');
  };

  // Subscription Actions
  const addSubscription = (sub) => {
    const newSub = {
      ...sub,
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      amount: parseFloat(sub.amount) || 0,
      active: true
    };
    setSubscriptions((prev) => [...prev, newSub]);
    addToast(`Added recurring bill: ${newSub.name}`);
  };

  const updateSubscription = (id, updated) => {
    setSubscriptions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updated, amount: parseFloat(updated.amount) || 0 } : s))
    );
    addToast('Subscription updated');
  };

  const deleteSubscription = (id) => {
    setSubscriptions((prev) => prev.filter((s) => s.id !== id));
    addToast('Subscription removed', 'info');
  };

  const toggleSubscription = (id) => {
    setSubscriptions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, active: !s.active } : s))
    );
  };

  // Category Actions
  const addCategory = (cat) => {
    const newCat = {
      ...cat,
      id: `cat_${Date.now()}`
    };
    setCategories((prev) => [...prev, newCat]);
    addToast(`Added category "${newCat.name}"`);
  };

  const deleteCategories = (ids) => {
    const removed = new Set(ids);
    setCategories((prev) => prev.filter((c) => !removed.has(c.id)));
    // Drop budget targets and remembered receipt items that point at them
    setBudgets((prev) => Object.fromEntries(Object.entries(prev).filter(([catId]) => !removed.has(catId))));
    setItemCategoryMemory((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([, catId]) => !removed.has(catId)))
    );
    addToast(ids.length === 1 ? 'Category deleted' : `${ids.length} categories deleted`, 'info');
  };

  const restoreDefaultCategory = (id) => {
    const cat = DEFAULT_CATEGORIES.find((c) => c.id === id);
    if (!cat) return;
    setCategories((prev) => (prev.some((c) => c.id === id) ? prev : [...prev, cat]));
    addToast(`Added "${cat.name}" back`);
  };

  const updateCategoryName = (id, newName) => {
    if (!newName.trim()) return;
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name: newName.trim() } : c))
    );
    addToast(`Category renamed to "${newName.trim()}"`);
  };

  // System Resets & Imports
  const clearAllData = () => {
    setTransactions([]);
    setBudgets({});
    setWeeklyBudget(0);
    setSubscriptions([]);
    addToast('Grocery data cleared', 'info');
  };

  // Receipt item category learning
  const rememberItemCategories = (items) => {
    const updates = {};
    items.forEach(({ name, categoryId }) => {
      const key = normalizeItemName(name);
      if (key && categoryId) updates[key] = categoryId;
    });
    if (Object.keys(updates).length > 0) {
      setItemCategoryMemory((prev) => ({ ...prev, ...updates }));
    }
  };

  // Returns items with remembered categories applied (only for categories that still exist)
  const applyItemCategoryMemory = (items) =>
    items.map((item) => {
      const remembered = itemCategoryMemory[normalizeItemName(item.name)];
      if (remembered && remembered !== item.categoryId && categories.some((c) => c.id === remembered)) {
        return { ...item, categoryId: remembered, learnedCategory: true };
      }
      return item;
    });

  const updateReceiptItemCategory = (txId, itemIndex, categoryId) => {
    const item = transactions.find((tx) => tx.id === txId)?.receiptItems?.[itemIndex];
    if (!item) return;
    setTransactions((prev) =>
      prev.map((tx) => {
        if (tx.id !== txId || !tx.receiptItems?.[itemIndex]) return tx;
        const receiptItems = tx.receiptItems.map((it, i) =>
          i === itemIndex ? { ...it, categoryId } : it
        );
        return {
          ...tx,
          receiptItems,
          categoryId: getPrimaryCategoryId(receiptItems, tx.categoryId)
        };
      })
    );
    rememberItemCategories([{ name: item.name, categoryId }]);
  };

  // Replace a receipt's lines (corrected prices, quantities, removed lines); the
  // amount paid stays as it is
  const updateReceiptItems = (txId, receiptItems) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? { ...tx, receiptItems, categoryId: getPrimaryCategoryId(receiptItems, tx.categoryId) }
          : tx
      )
    );
  };

  const importBackupData = (imported) => {
    try {
      if (imported.transactions) setTransactions(stripReceiptFiles(imported.transactions));
      if (imported.categories) setCategories(imported.categories);
      if (imported.budgets) setBudgets(imported.budgets);
      if (imported.weeklyBudget !== undefined) setWeeklyBudget(Number(imported.weeklyBudget) || 0);
      if (imported.subscriptions) setSubscriptions(imported.subscriptions);
      if (imported.currency) setCurrency(imported.currency);
      if (imported.itemCategoryMemory) setItemCategoryMemory(imported.itemCategoryMemory);
      addToast('Backup data imported successfully!');
    } catch {
      addToast('Failed to import backup file. Invalid format.', 'error');
    }
  };

  return (
    <ExpenseContext.Provider
      value={{
        // Data States
        transactions,
        categories,
        budgets,
        weeklyBudget,
        budgetPlan,
        activeBudgets,
        subscriptions,
        currency,
        theme,
        geminiApiKey,
        activeTab,
        selectedMonth,
        selectedYear,
        toasts,

        // Filters & Search
        searchQuery,
        filterCategory,
        filterType,
        filterPaymentMethod,
        sortBy,
        filteredTransactions,
        currentMonthTransactions,
        monthlyMetrics,

        // Modal States
        isTxModalOpen,
        editingTx,
        isBudgetModalOpen,
        isSubModalOpen,
        editingSub,
        isCategoryModalOpen,
        isReceiptScannerOpen,
        receiptViewerTx,
        isFileImportOpen,

        // Setters & Actions
        setTheme,
        setCurrency,
        setGeminiApiKey,
        setActiveTab,
        setSelectedMonth,
        setSelectedYear,
        setSearchQuery,
        setFilterCategory,
        setFilterType,
        setFilterPaymentMethod,
        setSortBy,
        handlePrevMonth,
        handleNextMonth,

        setIsTxModalOpen,
        setEditingTx,
        setIsBudgetModalOpen,
        setIsSubModalOpen,
        setEditingSub,
        setIsCategoryModalOpen,
        setIsReceiptScannerOpen,
        setReceiptViewerTx,
        setIsFileImportOpen,

        addTransaction,
        addBatchTransactions,
        importTransactionsFromFile,
        updateTransaction,
        deleteTransaction,
        duplicateTransaction,

        updateCategoryBudget,
        updateWeeklyBudget,

        addSubscription,
        updateSubscription,
        deleteSubscription,
        toggleSubscription,

        addCategory,
        deleteCategories,
        restoreDefaultCategory,
        categoryUsage,
        updateCategoryName,

        clearAllData,
        importBackupData,
        itemCategoryMemory,
        ...cloud,
        personal,
        rememberItemCategories,
        applyItemCategoryMemory,
        updateReceiptItemCategory,
        updateReceiptItems,
        addToast,
        removeToast
      }}
    >
      {children}
    </ExpenseContext.Provider>
  );
};

export const useExpense = () => {
  const context = useContext(ExpenseContext);
  if (!context) {
    throw new Error('useExpense must be used within an ExpenseProvider');
  }
  return context;
};
