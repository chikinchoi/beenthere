import { Building2, ChevronRight, Plane, Wallet } from 'lucide-react';
import type { Trip } from '../types/travel';
import { FlightGlobeMap } from './FlightGlobeMap';

interface OverviewPageProps {
  trip: Trip;
  onOpenDay: (dayNumber: number) => void;
  onOpenExpenses: () => void;
}

export function OverviewPage({ trip, onOpenDay, onOpenExpenses }: OverviewPageProps) {
  const travelSpend = trip.expenses
    .filter((e) => !e.isOptionalTripCost)
    .reduce((s, e) => s + e.amountHkd, 0);

  return (
    <div className="simple-page">
      <header className="day-head">
        <div>
          <span className="eyebrow">
            {trip.country} · {trip.startDate} → {trip.endDate}
          </span>
          <h1 className="page-h1">{trip.title}</h1>
        </div>
        <button
          type="button"
          className="spend-pill-btn"
          onClick={onOpenExpenses}
        >
          <Wallet size={15} />
          <span>HK${travelSpend.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
        </button>
      </header>

      {/* Real 3D Satellite Flight Globe (HKG → Destination) */}
      <FlightGlobeMap trip={trip} />

      {/* Days Jump Grid */}
      <section className="clean-card">
        <div className="clean-card-head">
          <h2>Days ({trip.days.length})</h2>
        </div>
        <div className="day-cards-grid">
          {trip.days.map((d) => (
            <button
              key={d.dayNumber}
              id={`card-day-${d.dayNumber}`}
              type="button"
              className="day-jump-card"
              onClick={() => onOpenDay(d.dayNumber)}
            >
              <div className="djc-top">
                <span className="day-dot" style={{ background: d.color }} />
                <span className="djc-num">Day {d.dayNumber}</span>
                <span className="djc-date">{d.date.slice(5)}</span>
              </div>
              <strong className="djc-region">{d.region}</strong>
              <span className="djc-go">
                {d.stops.length} spots <ChevronRight size={14} />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Compact Flights & Hotels Row */}
      <div className="overview-two-col">
        {trip.flights.length > 0 && (
          <section className="clean-card">
            <div className="clean-card-head">
              <h2>
                <Plane size={15} /> Flights
              </h2>
            </div>
            <ul className="compact-list">
              {trip.flights.map((f) => (
                <li key={f.id} className="compact-list-row">
                  <div>
                    <strong>
                      {f.from.code} → {f.to.code}
                    </strong>
                    <span className="compact-sub">
                      {f.date.slice(5)} · {f.departTime}–{f.arriveTime}
                    </span>
                  </div>
                  <span className="compact-badge">
                    {f.flightCode.includes('→') ? f.airline : `${f.flightCode} · ${f.airline}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {trip.hotels.length > 0 && (
          <section className="clean-card">
            <div className="clean-card-head">
              <h2>
                <Building2 size={15} /> Hotels
              </h2>
            </div>
            <ul className="compact-list">
              {trip.hotels.map((h) => (
                <li key={h.id} className="compact-list-row">
                  <div>
                    <strong>{h.name}</strong>
                    <span className="compact-sub">
                      {h.area} · {h.nights}N
                    </span>
                  </div>
                  <span className="mono-amount">
                    HK${h.priceHkd.toLocaleString('en-US', {
                      minimumFractionDigits: h.priceHkd % 1 === 0 ? 0 : 2,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
