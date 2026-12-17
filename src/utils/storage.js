const STORAGE_PREFIX = 'spendwise_';

export const loadFromStorage = (key, fallback) => {
  try {
    const item = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (item === null) return fallback;
    return JSON.parse(item);
  } catch (error) {
    console.error(`Error loading key "${key}" from localStorage:`, error);
    return fallback;
  }
};

// Returns false when the write fails (e.g. browser storage quota exceeded)
export const saveToStorage = (key, value) => {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Error saving key "${key}" to localStorage:`, error);
    return false;
  }
};

export const exportDataAsJSON = (stateData) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(stateData)], { type: 'application/json' }));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', url);
  downloadAnchor.setAttribute(
    'download',
    `expenses_tracker_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  );
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

export const exportTransactionsAsCSV = (transactions, categories, filename) => {
  const categoryMap = new Map(categories.map((cat) => [cat.id, cat.name]));

  const headers = ['ID', 'Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Description', 'Notes'];
  const rows = transactions.map((tx) => [
    `"${tx.id}"`,
    `"${tx.date}"`,
    `"${tx.type}"`,
    `"${categoryMap.get(tx.categoryId) || tx.categoryId || 'Uncategorized'}"`,
    Number(tx.amount) || 0,
    `"${tx.paymentMethod || 'credit_card'}"`,
    `"${(tx.description || '').replace(/"/g, '""')}"`,
    `"${(tx.notes || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename || `expenses_tracker_transactions_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
};

export { exportTransactionsAsExcel } from './fileImporter';

