import { useState } from 'react';
import { Check, Copy, Download, Plus, Share2, Trash2 } from 'lucide-react';
import type { ExpenseCategory, ExpenseItem, Trip } from '../types/travel';

interface ExpenseLedgerProps {
  trip: Trip;
  onAddExpense: (item: Omit<ExpenseItem, 'id'>) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORY_META: Record<ExpenseCategory, { label: string; color: string }> = {
  flights: { label: 'Flights', color: '#D95D39' },
  hotels: { label: 'Hotels', color: '#2B5B84' },
  transport: { label: 'Car / Transport', color: '#2A7B76' },
  tickets: { label: 'Tickets', color: '#C8922E' },
  food: { label: 'Food', color: '#B84A62' },
  cash: { label: 'Cash', color: '#5A7D5E' },
  other: { label: 'Other', color: '#64748B' },
};

export function ExpenseLedger({ trip, onAddExpense, onDeleteExpense }: ExpenseLedgerProps) {
  const [includeOptional, setIncludeOptional] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [inputCurrency, setInputCurrency] = useState<'HKD' | 'JPY'>('HKD');
  const [rawAmount, setRawAmount] = useState('');

  const visibleItems = includeOptional
    ? trip.expenses
    : trip.expenses.filter((e) => !e.isOptionalTripCost);

  const optionalTotal = trip.expenses
    .filter((e) => e.isOptionalTripCost)
    .reduce((sum, e) => sum + e.amountHkd, 0);

  const totalHkd = visibleItems.reduce((sum, e) => sum + e.amountHkd, 0);
  const perPersonHkd = totalHkd / Math.max(1, trip.travelers.length);

  const byCategory = (Object.keys(CATEGORY_META) as ExpenseCategory[])
    .map((cat) => {
      const amount = visibleItems
        .filter((e) => e.category === cat)
        .reduce((sum, e) => sum + e.amountHkd, 0);
      return { category: cat, amount, ...CATEGORY_META[cat] };
    })
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(rawAmount);
    if (!name.trim() || !numeric || numeric <= 0) return;

    const amountHkd =
      inputCurrency === 'JPY' ? Number((numeric / trip.exchangeRateHint).toFixed(2)) : numeric;

    onAddExpense({
      name: name.trim(),
      category,
      amountHkd,
      originalCurrency: inputCurrency,
      paidBy: '',
    });

    setName('');
    setRawAmount('');
    setShowAddForm(false);
  };

  const buildShareText = () =>
    [
      `✈️ ${trip.title} (${trip.startDate} – ${trip.endDate})`,
      `💰 Total: HK$${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })} (HK$${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })} / person)`,
      ``,
      ...visibleItems.map(
        (e) =>
          `• ${e.name}: HK$${e.amountHkd.toLocaleString('en-US', {
            minimumFractionDigits: e.amountHkd % 1 === 0 ? 0 : 2,
          })}`,
      ),
    ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadPostcard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F7F4EE';
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = '#14213D';
    ctx.fillRect(0, 0, 1080, 280);
    ctx.fillStyle = '#D95D39';
    ctx.fillRect(72, 68, 76, 6);

    ctx.fillStyle = '#E4DDD0';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(`ROAMATLAS · ${trip.startDate} — ${trip.endDate}`, 72, 120);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 50px Georgia, serif';
    ctx.fillText(trip.title, 72, 196);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(72, 330, 936, 155);
    ctx.strokeStyle = '#E4DDD0';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 330, 936, 155);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('TOTAL', 110, 384);
    ctx.fillText('PER PERSON', 580, 384);

    ctx.fillStyle = '#14213D';
    ctx.font = '700 48px monospace';
    ctx.fillText(`HK$${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 110, 448);
    ctx.fillStyle = '#D95D39';
    ctx.fillText(`HK$${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 580, 448);

    visibleItems.slice(0, 13).forEach((item, idx) => {
      const y = 550 + idx * 54;
      ctx.fillStyle = CATEGORY_META[item.category].color;
      ctx.fillRect(72, y - 16, 14, 14);
      ctx.fillStyle = '#1E293B';
      ctx.font = '500 23px sans-serif';
      ctx.fillText(item.name.slice(0, 40), 102, y - 1);
      ctx.font = '600 23px monospace';
      ctx.fillText(
        `HK$${item.amountHkd.toLocaleString('en-US', { minimumFractionDigits: item.amountHkd % 1 === 0 ? 0 : 2 })}`,
        760,
        y - 1,
      );
    });

    const link = document.createElement('a');
    link.download = `${trip.id}-expenses.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="simple-page">
      <header className="day-head">
        <div>
          <span className="eyebrow">{trip.title}</span>
          <h1 className="page-h1">Expenses</h1>
        </div>
        <button
          id="btn-share-summary"
          type="button"
          className="btn-primary-sm"
          onClick={() => setShowShareModal(true)}
        >
          <Share2 size={14} />
          Share
        </button>
      </header>

      {/* Clean Total Summary */}
      <section className="clean-card">
        <div className="expense-totals-row">
          <div>
            <span className="eyebrow">Total</span>
            <strong className="big-total">
              HK${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </div>
          <div>
            <span className="eyebrow">Per Person</span>
            <strong className="big-total is-accent">
              HK${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
          </div>
        </div>

        {/* Stacked Bar */}
        <div className="bar-pad">
          <div className="stacked-bar">
            {byCategory.map((c) => (
              <div
                key={c.category}
                className="stacked-seg"
                style={{
                  width: `${(c.amount / Math.max(1, totalHkd)) * 100}%`,
                  background: c.color,
                }}
              />
            ))}
          </div>
          <div className="cat-chips-row">
            {byCategory.map((c) => (
              <span key={c.category} className="cat-mini-chip">
                <span className="day-dot" style={{ background: c.color }} />
                {c.label} · HK${Math.round(c.amount).toLocaleString()}
              </span>
            ))}
          </div>
        </div>

        {optionalTotal > 0 && (
          <div className="opt-toggle-bar">
            <label className="switch-label">
              <input
                id="toggle-petsitter"
                type="checkbox"
                checked={includeOptional}
                onChange={(e) => setIncludeOptional(e.target.checked)}
              />
              <span>
                Include {trip.expenses.find((e) => e.isOptionalTripCost)?.name ?? 'Optional'} (+HK$
                {optionalTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })})
              </span>
            </label>
          </div>
        )}
      </section>

      {/* Item & Amount Only List (No Who Paid!) */}
      <section className="clean-card">
        <div className="clean-card-head">
          <h2>Items ({visibleItems.length})</h2>
          <button
            type="button"
            className="mini-action-btn"
            onClick={() => setShowAddForm((v) => !v)}
          >
            <Plus size={14} />
            Add
          </button>
        </div>

        {showAddForm && (
          <form className="compact-form" onSubmit={handleAddSubmit}>
            <input
              type="text"
              placeholder="Item name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="compact-form-row">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <select
                value={inputCurrency}
                onChange={(e) => setInputCurrency(e.target.value as 'HKD' | 'JPY')}
              >
                <option value="HKD">HKD</option>
                <option value="JPY">JPY</option>
              </select>
              <input
                type="number"
                step="0.01"
                placeholder="Amount"
                value={rawAmount}
                onChange={(e) => setRawAmount(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn-primary-sm">
              Save
            </button>
          </form>
        )}

        <ul className="expense-simple-list">
          {visibleItems.map((exp) => {
            const meta = CATEGORY_META[exp.category];
            return (
              <li key={exp.id} className="expense-simple-row">
                <div className="esr-left">
                  <span className="day-dot" style={{ background: meta.color }} />
                  <span className="esr-name">{exp.name}</span>
                </div>
                <div className="esr-right">
                  <strong className="mono-amount">
                    HK${exp.amountHkd.toLocaleString('en-US', {
                      minimumFractionDigits: exp.amountHkd % 1 === 0 ? 0 : 2,
                    })}
                  </strong>
                  <button
                    type="button"
                    className="trash-btn"
                    aria-label="Remove item"
                    onClick={() => onDeleteExpense(exp.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {showShareModal && (
        <div className="modal-backdrop" onClick={() => setShowShareModal(false)}>
          <div
            className="modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Share Trip Expenses"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h3>Share Expenses</h3>
              <button type="button" className="modal-close" onClick={() => setShowShareModal(false)}>
                ×
              </button>
            </div>
            <pre className="share-preview-box">{buildShareText()}</pre>
            <div className="modal-actions">
              <button type="button" className="btn-primary-sm" onClick={handleCopy}>
                {copiedSummary ? <Check size={14} /> : <Copy size={14} />}
                {copiedSummary ? 'Copied' : 'Copy'}
              </button>
              <button type="button" className="btn-subtle-sm" onClick={handleDownloadPostcard}>
                <Download size={14} />
                PNG Card
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
