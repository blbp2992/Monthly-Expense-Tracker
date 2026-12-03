import React, { useState, useEffect } from 'react';
import { useExpense } from '../../context/ExpenseContext';
import { DEFAULT_CURRENCIES, PAYMENT_METHODS } from '../../data/initialData';
import { annualDateLabel } from '../../utils/recurringBills';
import { X, Plus, Check } from 'lucide-react';

export const RecurringModal = () => {
  const {
    isSubModalOpen,
    setIsSubModalOpen,
    editingSub,
    setEditingSub,
    categories,
    addSubscription,
    updateSubscription,
    currency
  } = useExpense();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('cat_subscriptions');
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [dueDay, setDueDay] = useState(1);
  const [annualDate, setAnnualDate] = useState('');
  const [annualDateKind, setAnnualDateKind] = useState('renewal');
  const [datePrecision, setDatePrecision] = useState('day');
  const [paidCurrency, setPaidCurrency] = useState(currency.code);
  const [annualNote, setAnnualNote] = useState('');
  const [error, setError] = useState('');
  const isAnnual = billingCycle === 'yearly';
  const isPaidThrough = isAnnual && annualDateKind === 'paid-through';
  const [paymentMethod, setPaymentMethod] = useState('credit_card');

  // Subscriptions, or the first expense category if it was removed
  const defaultCategoryId = categories.some((c) => c.id === 'cat_subscriptions')
    ? 'cat_subscriptions'
    : categories.find((c) => c.type === 'expense')?.id || '';

  useEffect(() => {
    setError('');
    if (editingSub) {
      setName(editingSub.name || '');
      setAmount((editingSub.annualDateKind === 'paid-through' ? editingSub.lastPaidAmount : editingSub.amount) || '');
      setCategoryId(editingSub.categoryId || defaultCategoryId);
      setBillingCycle(editingSub.billingCycle || 'monthly');
      setDueDay(editingSub.dueDay || 1);
      setAnnualDate(editingSub.annualDate || '');
      setAnnualDateKind(editingSub.annualDateKind || 'renewal');
      setDatePrecision(editingSub.annualDate?.length === 7 ? 'month' : 'day');
      setPaidCurrency(editingSub.lastPaidCurrency || currency.code);
      setAnnualNote(editingSub.annualNote || '');
      setPaymentMethod(editingSub.paymentMethod || 'credit_card');
    } else {
      setName('');
      setAmount('');
      setCategoryId(defaultCategoryId);
      setBillingCycle('monthly');
      setDueDay(1);
      setAnnualDate('');
      setAnnualDateKind('renewal');
      setDatePrecision('day');
      setPaidCurrency(currency.code);
      setAnnualNote('');
      setPaymentMethod('credit_card');
    }
  }, [editingSub, isSubModalOpen, currency.code, defaultCategoryId]);

  if (!isSubModalOpen) return null;

  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return;
    if (isAnnual && (!annualDateLabel(annualDate) || annualDate.length !== (datePrecision === 'month' ? 7 : 10))) {
      setError('Enter a valid renewal or paid-through date.');
      return;
    }

    const payload = {
      name: name.trim(),
      amount: isPaidThrough ? 0 : Number(amount),
      categoryId,
      billingCycle,
      dueDay: isAnnual ? (Number(annualDate.slice(8)) || null) : Number(dueDay),
      annualDate: isAnnual ? annualDate : null,
      annualDateKind: isAnnual ? annualDateKind : null,
      annualNote: isAnnual ? annualNote.trim() : '',
      lastPaidAmount: isPaidThrough ? Number(amount) : null,
      lastPaidCurrency: isPaidThrough ? paidCurrency : null,
      paymentMethod,
      active: editingSub?.active ?? true
    };

    if (editingSub) {
      updateSubscription(editingSub.id, payload);
    } else {
      addSubscription(payload);
    }

    setIsSubModalOpen(false);
    setEditingSub(null);
  };

  return (
    <div className="modal-overlay" onClick={() => setIsSubModalOpen(false)}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {editingSub ? 'Edit Recurring Bill' : 'Add Recurring Bill / Subscription'}
          </h2>
          <button className="btn-icon" onClick={() => setIsSubModalOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="recurring-name">Subscription / Bill Name</label>
            <input
              type="text"
              required
              className="form-input"
              id="recurring-name"
              placeholder="e.g. Netflix, Spotify, Gym Membership, Internet"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="recurring-amount">{isAnnual ? 'Last paid' : 'Cost'} ({isPaidThrough ? paidCurrency : currency.code})</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                className="form-input"
                id="recurring-amount"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="recurring-cycle">Billing Cycle</label>
              <select
                className="form-input"
                id="recurring-cycle"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value)}
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-input"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {!isAnnual && <div className="form-group">
              <label className="form-label" htmlFor="recurring-day">Due Day of Month</label>
              <input
                type="number"
                min="1"
                max="31"
                required
                className="form-input"
                id="recurring-day"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
              />
            </div>}
          </div>

          {isAnnual && <>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="recurring-date-kind">Date type</label>
                <select className="form-input" id="recurring-date-kind" value={annualDateKind} onChange={e => setAnnualDateKind(e.target.value)}>
                  <option value="renewal">Next renewal</option>
                  <option value="paid-through">Paid through (renewal unconfirmed)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="recurring-date-precision">Date precision</label>
                <select className="form-input" id="recurring-date-precision" value={datePrecision} onChange={e => {
                  setDatePrecision(e.target.value);
                  setAnnualDate(e.target.value === 'month' ? annualDate.slice(0, 7) : '');
                }}>
                  <option value="day">Exact date</option>
                  <option value="month">Month only</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="recurring-annual-date">{datePrecision === 'month' ? 'Month and year' : 'Annual bill date'}</label>
                <input type="text" id="recurring-annual-date"
                  className="form-input" placeholder={datePrecision === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD'}
                  maxLength={datePrecision === 'month' ? 7 : 10} required value={annualDate}
                  onChange={e => setAnnualDate(e.target.value.trim())} />
              </div>
              {isPaidThrough && <div className="form-group">
                <label className="form-label" htmlFor="recurring-paid-currency">Last paid currency</label>
                <select className="form-input" id="recurring-paid-currency" value={paidCurrency} onChange={e => setPaidCurrency(e.target.value)}>
                  {DEFAULT_CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="recurring-annual-note">Renewal notes (optional)</label>
              <input className="form-input" id="recurring-annual-note" maxLength={240} value={annualNote} onChange={e => setAnnualNote(e.target.value)} />
            </div>
          </>}
          {error && <p role="alert" style={{ color: 'var(--expense-red)' }}>{error}</p>}
          <div className="form-group">
            <label className="form-label" htmlFor="recurring-method">Payment Method</label>
            <select
              className="form-input"
              id="recurring-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setIsSubModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingSub ? <Check size={16} /> : <Plus size={16} />}
              <span>{editingSub ? 'Save Changes' : 'Add Subscription'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
