/**
 * Financial Discipline — Data layer (localStorage)
 */

const STORAGE_KEY = 'financial_discipline';
const CYCLES_KEY = STORAGE_KEY + '_cycles';
const HISTORY_KEY = STORAGE_KEY + '_defeats';

function getCycles() {
  try {
    const raw = localStorage.getItem(CYCLES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function getActiveCycle() {
  const cycles = getCycles();
  const id = localStorage.getItem(STORAGE_KEY + '_active');
  return id ? cycles.find(c => c.id === id) || null : null;
}

function setActiveCycleId(id) {
  if (id) localStorage.setItem(STORAGE_KEY + '_active', id);
  else localStorage.removeItem(STORAGE_KEY + '_active');
}

function saveCycles(cycles) {
  localStorage.setItem(CYCLES_KEY, JSON.stringify(cycles));
}

function createCycle({ monthlyBudget, startDate, endDate }) {
  const cycles = getCycles();
  const id = 'c_' + Date.now();
  const cycle = {
    id,
    monthlyBudget: Number(monthlyBudget) || 0,
    startDate,
    endDate,
    expenses: [],
    recurring: [],
    createdAt: new Date().toISOString(),
  };
  cycles.push(cycle);
  saveCycles(cycles);
  setActiveCycleId(id);
  return cycle;
}

function updateCycle(cycle) {
  const cycles = getCycles().map(c => (c.id === cycle.id ? cycle : c));
  saveCycles(cycles);
  return cycle;
}

function addExpense(cycleId, { amount, category, comment }) {
  const cycles = getCycles();
  const cycle = cycles.find(c => c.id === cycleId);
  if (!cycle) return null;
  const expense = {
    id: 'e_' + Date.now(),
    amount: Number(amount) || 0,
    category: category || 'other',
    comment: (comment || '').trim(),
    date: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };
  cycle.expenses = cycle.expenses || [];
  cycle.expenses.push(expense);
  saveCycles(cycles);
  return expense;
}

function removeExpense(cycleId, expenseId) {
  const cycles = getCycles();
  const cycle = cycles.find(c => c.id === cycleId);
  if (!cycle || !cycle.expenses) return;
  cycle.expenses = cycle.expenses.filter(e => e.id !== expenseId);
  saveCycles(cycles);
}

function addRecurringExpense(cycleId, { amount, comment, frequency }) {
  const cycles = getCycles();
  const cycle = cycles.find(c => c.id === cycleId);
  if (!cycle) return null;
  const today = new Date().toISOString().slice(0, 10);
  cycle.recurring = cycle.recurring || [];
  const recurring = {
    id: 'r_' + Date.now(),
    amount: Number(amount) || 0,
    comment: (comment || '').trim(),
    frequency, // 'daily' | 'weekly' | 'monthly'
    startDate: today,
    lastAppliedDate: null,
    active: true,
  };
  cycle.recurring.push(recurring);
  saveCycles(cycles);
  return recurring;
}

function nextDate(dateStr, frequency) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'monthly') d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function applyRecurringForCycle(cycle) {
  if (!cycle) return;
  cycle.recurring = cycle.recurring || [];
  cycle.expenses = cycle.expenses || [];
  const today = new Date().toISOString().slice(0, 10);
  const endDate = cycle.endDate || today;

  for (const r of cycle.recurring) {
    if (!r.active || !r.frequency) continue;
    const startFrom = r.lastAppliedDate || r.startDate;
    if (!startFrom) continue;

    let next = r.lastAppliedDate ? nextDate(r.lastAppliedDate, r.frequency) : r.startDate;

    // Do not generate beyond cycle end or today
    const maxDate = endDate < today ? endDate : today;

    while (next && next <= maxDate) {
      // Avoid duplicating if an expense with same recurringId and date already exists
      const already = cycle.expenses.some(
        e => e.recurringId === r.id && (e.date || e.createdAt?.slice(0, 10)) === next,
      );
      if (!already) {
        const expense = {
          id: 'e_' + Date.now() + '_' + Math.random().toString(16).slice(2),
          amount: Number(r.amount) || 0,
          category: 'recurring',
          comment: r.comment || '',
          date: next,
          createdAt: new Date().toISOString(),
          recurringId: r.id,
        };
        cycle.expenses.push(expense);
      }
      r.lastAppliedDate = next;
      next = nextDate(next, r.frequency);
    }
  }
}

function getActiveCycleWithRecurring() {
  const cycles = getCycles();
  const id = localStorage.getItem(STORAGE_KEY + '_active');
  if (!id) return null;
  const cycle = cycles.find(c => c.id === id);
  if (!cycle) return null;
  applyRecurringForCycle(cycle);
  saveCycles(cycles);
  return cycle;
}

function getDefeatsHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function addDefeat(record) {
  const history = getDefeatsHistory();
  history.push({ ...record, at: new Date().toISOString() });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function getDaysSurvived(cycle) {
  const start = new Date(cycle.startDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  start.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((today - start) / (24 * 60 * 60 * 1000)));
}

function archiveAndNewCycle(newCycleParams) {
  const active = getActiveCycle();
  if (active) {
    const history = getDefeatsHistory();
    history.push({
      cycleId: active.id,
      daysSurvived: getDaysSurvived(active),
      overspent: Math.max(0, (active.expenses || []).reduce((s, e) => s + e.amount, 0) - active.monthlyBudget),
      endReason: 'manual_new_cycle',
    });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }
  setActiveCycleId(null);
  return createCycle(newCycleParams);
}

window.FinancialDisciplineStore = {
  getCycles,
  getActiveCycle,
  getActiveCycleWithRecurring,
  createCycle,
  updateCycle,
  addExpense,
  removeExpense,
  addRecurringExpense,
  getDefeatsHistory,
  addDefeat,
  archiveAndNewCycle,
  setActiveCycleId,
};
