import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  Share2,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type { ExpenseCategory, ExpenseItem, Trip } from '../types/travel';

interface ExpenseLedgerProps {
  trip: Trip;
  onAddExpense: (item: Omit<ExpenseItem, 'id'>) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORY_META: Record<ExpenseCategory, { label: string; color: string }> = {
  flights: { label: 'Flights & Seats', color: '#D95D39' },
  hotels: { label: 'Hotels & Stays', color: '#2B5B84' },
  transport: { label: 'Car & Transport', color: '#2A7B76' },
  tickets: { label: 'Museums & Tickets', color: '#C8922E' },
  food: { label: 'Food & Dining', color: '#B84A62' },
  cash: { label: 'On-Trip Cash Pool', color: '#5A7D5E' },
  other: { label: 'Other / Pet Care', color: '#64748B' },
};

export function ExpenseLedger({ trip, onAddExpense, onDeleteExpense }: ExpenseLedgerProps) {
  const [includeOptional, setIncludeOptional] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Add Expense Form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [inputCurrency, setInputCurrency] = useState<'HKD' | 'JPY'>('HKD');
  const [rawAmount, setRawAmount] = useState('');
  const [paidBy, setPaidBy] = useState(trip.travelers[0] || 'G');
  const [remarks, setRemarks] = useState('');

  const filteredExpenses = includeOptional
    ? trip.expenses
    : trip.expenses.filter((e) => !e.isOptionalTripCost);

  const optionalTotal = trip.expenses
    .filter((e) => e.isOptionalTripCost)
    .reduce((sum, e) => sum + e.amountHkd, 0);

  const totalHkd = filteredExpenses.reduce((sum, e) => sum + e.amountHkd, 0);
  const travelerCount = Math.max(1, trip.travelers.length);
  const perPersonHkd = totalHkd / travelerCount;

  // Category breakdown
  const byCategory = (Object.keys(CATEGORY_META) as ExpenseCategory[])
    .map((cat) => {
      const amount = filteredExpenses
        .filter((e) => e.category === cat)
        .reduce((sum, e) => sum + e.amountHkd, 0);
      return { category: cat, amount, ...CATEGORY_META[cat] };
    })
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  // Payer split calculation
  const payerTotals = trip.travelers.map((person) => {
    const paid = filteredExpenses
      .filter((e) => e.paidBy === person)
      .reduce((sum, e) => sum + e.amountHkd, 0);
    return { person, paid, balance: paid - perPersonHkd };
  });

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
      originalAmount: inputCurrency === 'JPY' ? numeric : undefined,
      originalCurrency: inputCurrency,
      paidBy,
      remarks: remarks.trim() || (inputCurrency === 'JPY' ? `¥${numeric.toLocaleString()}` : undefined),
    });

    setName('');
    setRawAmount('');
    setRemarks('');
    setShowAddForm(false);
  };

  const buildShareText = () => {
    const hotelLines = trip.hotels
      .map(
        (h) =>
          `  • ${h.name} (${h.area}, ${h.nights}N) — HK$${h.priceHkd.toLocaleString('en-US', {
            minimumFractionDigits: h.priceHkd % 1 === 0 ? 0 : 2,
          })}`,
      )
      .join('\n');

    const dayLines = trip.days
      .map((d) => `  Day ${d.dayNumber} (${d.date.slice(5)}): ${d.title}`)
      .join('\n');

    return [
      `✈️ ${trip.title} (${trip.startDate} to ${trip.endDate})`,
      `${trip.days.length} Days · ${trip.travelers.length} Travelers`,
      ``,
      `💰 Total Spent${includeOptional ? ' (incl. pet care)' : ' (travel only)'}: HK$${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })} (HK$${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })} / person)`,
      ...byCategory.map(
        (c) => `  • ${c.label}: HK$${c.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      ),
      ``,
      `🏨 Where We Stayed:`,
      hotelLines,
      ``,
      `🗺️ Route Highlights:`,
      dayLines,
      ``,
      `Logged on RoamAtlas`,
    ].join('\n');
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadPostcard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm paper backdrop
    ctx.fillStyle = '#F7F4EE';
    ctx.fillRect(0, 0, 1080, 1350);

    // Header Navy Band
    ctx.fillStyle = '#14213D';
    ctx.fillRect(0, 0, 1080, 320);

    ctx.fillStyle = '#D95D39';
    ctx.fillRect(72, 76, 84, 6);

    ctx.fillStyle = '#E4DDD0';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(`ROAMATLAS · ${trip.country.toUpperCase()} · ${trip.startDate} — ${trip.endDate}`, 72, 128);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 54px Georgia, serif';
    ctx.fillText(trip.title, 72, 206);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '400 26px sans-serif';
    ctx.fillText(trip.subtitle.slice(0, 62), 72, 260);

    // Big Spend Highlight Card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(72, 368, 936, 170);
    ctx.strokeStyle = '#E4DDD0';
    ctx.lineWidth = 2;
    ctx.strokeRect(72, 368, 936, 170);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('TOTAL SPENT', 112, 422);
    ctx.fillText('PER PERSON', 580, 422);

    ctx.fillStyle = '#14213D';
    ctx.font = '700 52px monospace';
    ctx.fillText(`HK$${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 112, 492);
    ctx.fillStyle = '#D95D39';
    ctx.fillText(`HK$${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 580, 492);

    // Breakdown list
    ctx.fillStyle = '#14213D';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText('Cost Breakdown', 72, 608);

    byCategory.slice(0, 6).forEach((cat, idx) => {
      const y = 660 + idx * 54;
      ctx.fillStyle = cat.color;
      ctx.fillRect(72, y - 18, 16, 16);
      ctx.fillStyle = '#1E293B';
      ctx.font = '500 24px sans-serif';
      ctx.fillText(cat.label, 104, y - 2);
      ctx.font = '600 24px monospace';
      ctx.fillText(`HK$${cat.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 740, y - 2);
    });

    // Hotels section
    ctx.fillStyle = '#14213D';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText('Where We Stayed', 72, 1020);

    trip.hotels.slice(0, 4).forEach((h, idx) => {
      const y = 1072 + idx * 52;
      ctx.fillStyle = '#334155';
      ctx.font = '500 23px sans-serif';
      ctx.fillText(`${h.name} · ${h.area} (${h.nights}N)`, 72, y);
      ctx.fillStyle = '#2A7B76';
      ctx.font = '600 23px monospace';
      ctx.fillText(`HK$${h.priceHkd.toLocaleString('en-US')}`, 800, y);
    });

    ctx.fillStyle = '#64748B';
    ctx.font = '500 20px sans-serif';
    ctx.fillText('Generated by RoamAtlas — Interactive 3D Travel Atlas', 72, 1300);

    const link = document.createElement('a');
    link.download = `${trip.id}-summary-postcard.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="expense-view">
      {/* Top KPI Summary Row */}
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <span className="section-kicker">Synced from Notion · HKD Ledger</span>
            <h2 className="card-heading">How Much We Spent</h2>
          </div>

          <div className="expense-header-actions">
            {optionalTotal > 0 && (
              <label className="switch-label">
                <input
                  id="toggle-petsitter"
                  type="checkbox"
                  checked={includeOptional}
                  onChange={(e) => setIncludeOptional(e.target.checked)}
                />
                <span>Include Bu petsitter (+HK${optionalTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })})</span>
              </label>
            )}

            <button
              id="btn-share-summary"
              type="button"
              className="btn-primary-sm"
              onClick={() => setShowShareModal(true)}
            >
              <Share2 size={14} />
              Share Trip Spend
            </button>
          </div>
        </div>

        <div className="spend-kpi-grid">
          <div className="kpi-box">
            <span className="kpi-label">
              <Wallet size={14} />
              {includeOptional ? 'Grand Total (All Items)' : 'Pure Travel Spend'}
            </span>
            <strong className="kpi-value">
              HK${totalHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </strong>
            <span className="kpi-sub">
              ≈ ¥{Math.round(totalHkd * trip.exchangeRateHint).toLocaleString()} JPY
            </span>
          </div>

          <div className="kpi-box">
            <span className="kpi-label">
              <Users size={14} />
              Per Person ({travelerCount} travelers)
            </span>
            <strong className="kpi-value is-accent">
              HK${perPersonHkd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </strong>
            <span className="kpi-sub">
              HK${Math.round(perPersonHkd / Math.max(1, trip.days.length)).toLocaleString()} / person / day
            </span>
          </div>

          <div className="kpi-box">
            <span className="kpi-label">Split Settlement ({trip.travelers.join(' & ')})</span>
            <div className="split-rows">
              {payerTotals.map((p) => (
                <div key={p.person} className="split-row">
                  <span>
                    <strong>{p.person}</strong> paid HK$
                    {p.paid.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <span className={`split-delta ${p.balance >= 0 ? 'is-pos' : 'is-neg'}`}>
                    {p.balance >= 0 ? '+' : '-'}HK$
                    {Math.abs(p.balance).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Stacked Category Proportion Bar */}
        <div className="category-bar-wrap">
          <div className="stacked-bar" aria-label="Expense distribution by category">
            {byCategory.map((cat) => (
              <div
                key={cat.category}
                className="stacked-seg"
                style={{
                  width: `${(cat.amount / Math.max(1, totalHkd)) * 100}%`,
                  background: cat.color,
                }}
                title={`${cat.label}: HK$${cat.amount.toFixed(2)}`}
              />
            ))}
          </div>

          <div className="category-legend-grid">
            {byCategory.map((cat) => {
              const pct = Math.round((cat.amount / Math.max(1, totalHkd)) * 100);
              return (
                <div key={cat.category} className="cat-legend-item">
                  <span className="day-dot" style={{ background: cat.color }} />
                  <span className="cat-name">{cat.label}</span>
                  <strong className="cat-amt">
                    HK${cat.amount.toLocaleString('en-US', { minimumFractionDigits: cat.amount % 1 === 0 ? 0 : 2 })}
                  </strong>
                  <span className="cat-pct">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Itemized Expense Table + Add New Expense */}
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <span className="section-kicker">Itemized Receipts</span>
            <h2 className="card-heading">All Expenses ({filteredExpenses.length} items)</h2>
          </div>
          <button
            type="button"
            className="btn-subtle-sm"
            onClick={() => setShowAddForm((v) => !v)}
          >
            <Plus size={14} />
            {showAddForm ? 'Close Form' : 'Add Expense'}
          </button>
        </div>

        {showAddForm && (
          <form className="inline-add-form" onSubmit={handleAddSubmit}>
            <div className="form-row-grid">
              <input
                type="text"
                placeholder="Item name (e.g. Ferry tickets, Ramen)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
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
              <div className="currency-input-group">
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
              <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                {trip.travelers.map((t) => (
                  <option key={t} value={t}>
                    Paid by {t}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              placeholder="Remarks (optional)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
            <div className="inline-form-actions">
              <button type="submit" className="btn-primary-sm">
                Add to Ledger
              </button>
              <button type="button" className="btn-ghost-sm" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="table-scroll">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Paid By</th>
                <th>Remarks</th>
                <th className="num-col">Amount (HKD)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((exp) => {
                const meta = CATEGORY_META[exp.category];
                return (
                  <tr key={exp.id}>
                    <td className="ledger-item-name">
                      {exp.name}
                      {exp.isOptionalTripCost && <span className="opt-tag">Optional</span>}
                    </td>
                    <td>
                      <span className="cat-pill">
                        <span className="day-dot" style={{ background: meta.color }} />
                        {meta.label}
                      </span>
                    </td>
                    <td>
                      <span className="payer-mini">{exp.paidBy}</span>
                    </td>
                    <td className="muted-cell">{exp.remarks || '—'}</td>
                    <td className="num-col mono-num">
                      HK${exp.amountHkd.toLocaleString('en-US', {
                        minimumFractionDigits: exp.amountHkd % 1 === 0 ? 0 : 2,
                      })}
                    </td>
                    <td className="action-col">
                      <button
                        type="button"
                        className="trash-btn"
                        title="Remove expense"
                        onClick={() => onDeleteExpense(exp.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Share Summary Card Modal */}
      {showShareModal && (
        <div className="modal-backdrop" onClick={() => setShowShareModal(false)}>
          <div
            className="modal-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Shareable Trip and Spend Card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span className="section-kicker">Tell Friends Where You Went</span>
                <h3>Shareable Trip & Spend Card</h3>
              </div>
              <button type="button" className="modal-close" onClick={() => setShowShareModal(false)}>
                ×
              </button>
            </div>

            <pre className="share-preview-box">{buildShareText()}</pre>

            <div className="modal-actions">
              <button type="button" className="btn-primary-sm" onClick={handleCopyShare}>
                {copiedSummary ? <Check size={14} /> : <Copy size={14} />}
                {copiedSummary ? 'Copied to Clipboard!' : 'Copy Text Summary'}
              </button>
              <button type="button" className="btn-subtle-sm" onClick={handleDownloadPostcard}>
                <Download size={14} />
                Download PNG Postcard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
