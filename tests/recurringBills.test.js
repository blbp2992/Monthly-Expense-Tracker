import test from 'node:test';
import assert from 'node:assert/strict';
import { annualDateLabel, monthlyBillEquivalent } from '../src/utils/recurringBills.js';

test('annual dates support day or month precision without guessing a day', () => {
  assert.equal(annualDateLabel('2027-03'), 'March 2027');
  assert.equal(annualDateLabel('2027-03-08'), 'Mar 8, 2027');
  assert.equal(annualDateLabel('2027-02-29'), '');
  assert.equal(annualDateLabel('2028-02-29'), 'Feb 29, 2028');
  assert.equal(annualDateLabel('2027-13'), '');
});

test('cost equivalent ignores unconfirmed prepaid renewals, legacy annual dates and inactive bills', () => {
  assert.equal(monthlyBillEquivalent({active: true, billingCycle:'monthly', amount: 30}), 30);
  assert.equal(monthlyBillEquivalent({active: true, billingCycle:'yearly', amount: 120, annualDate: '2027-03'}), 10);
  assert.equal(monthlyBillEquivalent({active: true, billingCycle:'yearly', amount: 120, annualDate: '2027-03', annualDateKind: 'paid-through'}), 0);
  assert.equal(monthlyBillEquivalent({active: true, billingCycle:'yearly', amount: 120, dueDay: 15}), 0);
  assert.equal(monthlyBillEquivalent({active: false, billingCycle:'monthly', amount: 30}), 0);
});
