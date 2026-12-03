import React, { useEffect, useRef, useState } from 'react';
import {
  X, Receipt, Utensils, ShoppingBag, TrainFront, House, Wallet, Clapperboard,
  Car, Plane, Users, HeartPulse, GraduationCap, ShoppingBasket, PawPrint, Tag
} from 'lucide-react';

export const ENTRY_CATEGORIES = [
  'Food & Drink', 'Shopping', 'Transport', 'Home', 'Bills & Fees', 'Entertainment',
  'Car', 'Travel', 'Family & Personal', 'Healthcare', 'Education', 'Groceries'
];

const categoryArt = new Map([
  ['Food & Drink', [Utensils, '#ffc775']], ['Restaurant', [Utensils, '#ffc775']],
  ['Shopping', [ShoppingBag, '#eab2f5']], ['Transport', [TrainFront, '#ffdd72']],
  ['Home', [House, '#e1c399']], ['Bills & Fees', [Wallet, '#8ce2c6']],
  ['Entertainment', [Clapperboard, '#ffc594']], ['Car', [Car, '#9ac5ff']],
  ['Travel', [Plane, '#ffb3ce']], ['Family & Personal', [Users, '#9dcfff']],
  ['Healthcare', [HeartPulse, '#ffa9b1']], ['Education', [GraduationCap, '#9eb7ff']],
  ['Groceries', [ShoppingBasket, '#bce298']], ['Puppies', [PawPrint, '#e2bc9b']],
  ['Pets', [PawPrint, '#e2bc9b']]
]);
const quickLabels = ['Breakfast', 'Lunch', 'Coffee', 'Dinner'];
const formatDate = new Intl.DateTimeFormat('en-SG', { dateStyle: 'medium', timeZone: 'UTC' });

export function ExpenseEntrySheet({ draft, categories, wallets, error, onChange, onClose, onSave }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const [allCategories, setAllCategories] = useState(false);
  const [pickedIcon, pickedColor] = categoryArt.get(draft.category) ?? [draft.category ? Tag : Receipt, '#a5f0d0'];
  const PickedIcon = pickedIcon;
  const shown = allCategories || !draft.category || categories.indexOf(draft.category) < 12
    ? (allCategories ? categories : categories.slice(0, 12))
    : [...categories.slice(0, 11), draft.category];
  const chosenLabels = draft.labels.split(',').map((s) => s.trim()).filter(Boolean);
  const day = draft.date ? new Date(draft.date + 'T00:00:00Z') : null;
  const dateHint = day && Number.isFinite(day.getTime()) ? formatDate.format(day) : 'Choose date';

  useEffect(() => {
    const node = dialog.current;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (node.open) node.close();
      document.body.style.overflow = priorOverflow;
    };
  }, []);

  const toggleLabel = (label) => {
    onChange({
      ...draft, labels: (chosenLabels.includes(label)
        ? chosenLabels.filter((value) => value !== label)
        : [...chosenLabels, label]).join(', ')
    });
  };

  return (
    <dialog
      ref={dialog}
      className="entry-sheet"
      aria-labelledby="personal-entry-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      <form className="entry-form" aria-label="Personal expense entry" onSubmit={onSave}>
        <header className="entry-header">
          <button ref={closeButton} type="button" className="entry-close" onClick={onClose} aria-label="Close expense entry">
            <X size={21} aria-hidden="true" />
          </button>
          <h3 id="personal-entry-title">{draft.id ? 'Edit expense' : 'New expense'}</h3>
          <span className="entry-ledger">Personal</span>
        </header>

        <div className="entry-body">
          <div className="entry-hero">
            <span className="entry-chosen-icon" style={{ '--entry-accent': pickedColor }}>
              <PickedIcon size={27} aria-hidden="true" />
            </span>
            <label className="entry-amount">
              <span className="entry-visually-hidden">Amount (SGD)</span>
              <input inputMode="decimal" placeholder="0" required maxLength={12} value={draft.amount}
                onChange={(e) => onChange({ ...draft, amount: e.target.value })} />
              <span aria-hidden="true">SGD</span>
            </label>
          </div>

          <div className="entry-note">
            <label>
              <span className="entry-visually-hidden">Note (optional)</span>
              <input type="text" maxLength={500} placeholder="Describe your transaction" value={draft.note}
                onChange={(e) => onChange({ ...draft, note: e.target.value })} />
            </label>
            <div className="entry-tags" aria-label="Quick labels">
              <Tag size={15} aria-hidden="true" />
              {quickLabels.map((label) => (
                <button key={label} type="button" aria-pressed={chosenLabels.includes(label)}
                  onClick={() => toggleLabel(label)}>{label}</button>
              ))}
            </div>
          </div>

          <fieldset className="entry-category">
            <legend>Select category</legend>
            <div className="entry-category-grid">
              {shown.map((category) => {
                const [Icon, color] = categoryArt.get(category) ?? [Tag, '#b8c7ff'];
                return (
                  <button type="button" key={category} aria-pressed={draft.category === category}
                    onClick={() => onChange({ ...draft, category })} style={{ '--entry-accent': color }}>
                    <span className="entry-category-icon"><Icon size={23} aria-hidden="true" /></span>
                    <span>{category}</span>
                  </button>
                );
              })}
            </div>
            {categories.length > 12 && (
              <button className="entry-more-categories" type="button" onClick={() => setAllCategories(!allCategories)}>
                {allCategories ? 'Show fewer categories' : 'Show all categories'}
              </button>
            )}
          </fieldset>

          <details className="entry-details">
            <summary>More details <span>{dateHint}{draft.wallet ? ' · ' + draft.wallet : ''}</span></summary>
            <div className="entry-details-grid">
              <label>Date <input type="date" required value={draft.date} onChange={(e) => onChange({ ...draft, date: e.target.value })} /></label>
              <label>Wallet (optional)
                <input list="personal-wallet-options" maxLength={80} value={draft.wallet}
                  onChange={(e) => onChange({ ...draft, wallet: e.target.value })} />
                <datalist id="personal-wallet-options">{wallets.map((wallet) => <option key={wallet} value={wallet} />)}</datalist>
              </label>
              <label>Category name
                <input list="personal-category-options" maxLength={80} value={draft.category}
                  onChange={(e) => onChange({ ...draft, category: e.target.value })} />
                <datalist id="personal-category-options">{categories.map((category) => <option key={category} value={category} />)}</datalist>
              </label>
              <label>Labels (optional)
                <input maxLength={160} value={draft.labels} onChange={(e) => onChange({ ...draft, labels: e.target.value })} />
              </label>
            </div>
          </details>
        </div>

        <footer className="entry-footer">
          {error && <p role="alert" className="personal-error">{error}</p>}
          <button type="submit" className="btn btn-primary">Save expense</button>
        </footer>
      </form>
    </dialog>
  );
}
