import { formatDate, getMonthName } from './formatters.js';

export function annualDateLabel(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(value)) return '';
  const [year, month, day] = value.split('-');
  if (!day) return `${getMonthName(month)} ${year}`;
  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  return Number(day) > 0 && Number(day) <= daysInMonth ? formatDate(value) : '';
}

export function monthlyBillEquivalent(bill) {
  if (!bill.active) return 0;
  const amount = Number(bill.amount) || 0;
  if (bill.billingCycle !== 'yearly') return amount;
  if (bill.annualDateKind === 'paid-through' || !annualDateLabel(bill.annualDate)) return 0;
  return amount / 12;
}
