import React, { useRef } from 'react';
import { ExpenseProvider, useExpense } from './context/ExpenseContext';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { OverallDashboard } from './components/Dashboard/OverallDashboard';
import { SummaryCards } from './components/Dashboard/SummaryCards';
import { BudgetProgress } from './components/Dashboard/BudgetProgress';
import { ChartsSection } from './components/Dashboard/ChartsSection';
import { TransactionList } from './components/Transactions/TransactionList';
import { TransactionModal } from './components/Transactions/TransactionModal';
import { CategoryExplorer } from './components/Categories/CategoryExplorer';
import { BudgetManager } from './components/Budgets/BudgetManager';
import { RecurringTracker } from './components/Subscriptions/RecurringTracker';
import { DeepAnalytics } from './components/Analytics/DeepAnalytics';
import { SettingsView } from './components/Settings/SettingsView';
import { ReceiptScannerModal } from './components/Receipts/ReceiptScannerModal';
import { ReceiptViewerModal } from './components/Receipts/ReceiptViewerModal';
import { FileImportModal } from './components/Transactions/FileImportModal';
import { PersonalView } from './components/Personal/PersonalView';
import { ToastContainer } from './components/UI/ToastContainer';
import { UpdateBanner } from './components/UI/UpdateBanner';

const MainApp = () => {
  const { activeTab, setActiveTab, cloudUser } = useExpense();
  const personalEntry = useRef(null);
  const personalView = { 'personal-dashboard': 'dashboard', 'personal-analysis': 'analysis', 'personal-transactions': 'transactions' }[activeTab];

  return (
    <div className="app-container">
      <main className="main-content">
        <Header onAddPersonal={() => personalEntry.current?.openNew()} />
        <Navigation />

        {/* Dynamic Views */}
        {activeTab === 'dashboard' && <OverallDashboard />}

        {activeTab === 'groceries' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="ledger-heading">
              <h2>Groceries Dashboard</h2>
              <div className="ledger-actions">
                <button className="btn btn-secondary" onClick={() => setActiveTab('transactions')}>View transactions</button>
              </div>
            </div>
            <SummaryCards />
            <div className="dashboard-grid">
              <ChartsSection />
              <BudgetProgress />
            </div>
          </div>
        )}

        {activeTab === 'transactions' && (
          <section className="ledger-page">
            <h2>Groceries Transactions</h2>
            <TransactionList />
          </section>
        )}

        {activeTab === 'categories' && <CategoryExplorer />}

        {['budgets', 'subscriptions'].includes(activeTab) && (
          <>
            <div className="ledger-actions">
              <button className={`btn ${activeTab === 'budgets' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={activeTab === 'budgets'} onClick={() => setActiveTab('budgets')}>Monthly Budgets</button>
              <button className={`btn ${activeTab === 'subscriptions' ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={activeTab === 'subscriptions'} onClick={() => setActiveTab('subscriptions')}>Recurring &amp; Bills</button>
            </div>
            {activeTab === 'budgets' ? <BudgetManager /> : <RecurringTracker />}
          </>
        )}


        {activeTab === 'analytics' && <section className="ledger-page"><h2>Groceries Analysis</h2><DeepAnalytics /></section>}

        {personalView && <PersonalView key={cloudUser?.uid || 'local'} ref={personalEntry} view={personalView} onNavigate={setActiveTab} />}

        {activeTab === 'settings' && <SettingsView key={cloudUser?.uid || 'local'} />}
      </main>

      {/* Global Modals & Notifications */}
      <TransactionModal />
      <ReceiptScannerModal />
      <ReceiptViewerModal />
      <FileImportModal />
      <ToastContainer />
      <UpdateBanner />
    </div>
  );
};

export default function App() {
  return (
    <ExpenseProvider>
      <MainApp />
    </ExpenseProvider>
  );
}
