import { useState } from 'react';
import {
  Building2,
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  Fuel,
  MapPin,
  Plane,
  UserCheck,
} from 'lucide-react';
import type { HotelStay, Trip } from '../types/travel';

interface StaysAndTransportProps {
  trip: Trip;
  onLocateHotel: (hotel: HotelStay) => void;
}

export function StaysAndTransport({ trip, onLocateHotel }: StaysAndTransportProps) {
  const [openGuideId, setOpenGuideId] = useState<string | null>(trip.guides[0]?.id ?? null);

  const totalHotelCost = trip.hotels.reduce((sum, h) => sum + h.priceHkd, 0);
  const totalNights = trip.hotels.reduce((sum, h) => sum + h.nights, 0);
  const flightExpenses = trip.expenses
    .filter((e) => e.category === 'flights')
    .reduce((sum, e) => sum + e.amountHkd, 0);
  const transportExpenses = trip.expenses
    .filter((e) => e.category === 'transport')
    .reduce((sum, e) => sum + e.amountHkd, 0);

  return (
    <div className="stays-view">
      {/* Flights Boarding Pass Strip */}
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <span className="section-kicker">Air Travel</span>
            <h2 className="card-heading">Flight History & Boarding Passes</h2>
          </div>
          {flightExpenses > 0 && (
            <div className="metric-pill">
              Total Flights & Seats:{' '}
              <strong>HK${flightExpenses.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
            </div>
          )}
        </div>

        <div className="flights-grid">
          {trip.flights.map((leg) => (
            <div key={leg.id} className="boarding-pass">
              <div className="bp-top">
                <span className="bp-airline">{leg.airline}</span>
                <span className="bp-dir">
                  {leg.direction === 'outbound' ? 'Outbound Flight' : 'Return Flight'}
                </span>
              </div>

              <div className="bp-route-row">
                <div className="bp-airport">
                  <strong className="bp-code">{leg.from.code}</strong>
                  <span className="bp-city">{leg.from.city}</span>
                  <span className="bp-time">{leg.departTime}</span>
                </div>

                <div className="bp-connector">
                  <span className="bp-dist">{leg.distanceKm.toLocaleString()} km</span>
                  <div className="bp-track">
                    <span className="bp-dot" />
                    <span className="bp-dash" />
                    <Plane size={16} className="bp-plane-icon" />
                    <span className="bp-dash" />
                    <span className="bp-dot" />
                  </div>
                  <span className="bp-date">{leg.date}</span>
                </div>

                <div className="bp-airport bp-airport-right">
                  <strong className="bp-code">{leg.to.code}</strong>
                  <span className="bp-city">{leg.to.city}</span>
                  <span className="bp-time">{leg.arriveTime}</span>
                </div>
              </div>

              {leg.notes && <p className="bp-note">{leg.notes}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Hotel Stays Cards */}
      <section className="panel-card">
        <div className="panel-header">
          <div>
            <span className="section-kicker">Accommodation Ledger</span>
            <h2 className="card-heading">
              Hotels & Stays ({totalNights} {totalNights === 1 ? 'Night' : 'Nights'})
            </h2>
          </div>
          <div className="metric-pill">
            Total Stays:{' '}
            <strong>HK${totalHotelCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
            {totalNights > 0 && (
              <span className="muted-inline">
                {' '}
                (HK${Math.round(totalHotelCost / totalNights).toLocaleString()}/night avg)
              </span>
            )}
          </div>
        </div>

        <div className="hotels-grid">
          {trip.hotels.map((hotel) => {
            const perNight = hotel.nights > 0 ? hotel.priceHkd / hotel.nights : hotel.priceHkd;
            return (
              <article key={hotel.id} className="hotel-card">
                <div className="hotel-card-top">
                  <span className="hotel-area-tag">
                    <MapPin size={12} />
                    {hotel.area}
                  </span>
                  <span className="payer-chip">
                    <UserCheck size={12} />
                    Paid by {hotel.paidBy}
                  </span>
                </div>

                <h3 className="hotel-name">{hotel.name}</h3>
                {hotel.localName && hotel.localName !== hotel.name && (
                  <p className="hotel-local">{hotel.localName}</p>
                )}

                <div className="hotel-dates">
                  <Calendar size={13} />
                  <span>
                    {hotel.checkIn} → {hotel.checkOut} · {hotel.nights}{' '}
                    {hotel.nights === 1 ? 'night' : 'nights'}
                  </span>
                </div>

                {hotel.highlight && <p className="hotel-highlight">{hotel.highlight}</p>}

                <div className="hotel-footer">
                  <div className="hotel-price-block">
                    <strong className="hotel-price">
                      HK${hotel.priceHkd.toLocaleString('en-US', {
                        minimumFractionDigits: hotel.priceHkd % 1 === 0 ? 0 : 2,
                      })}
                    </strong>
                    <span className="hotel-per-night">
                      HK${Math.round(perNight).toLocaleString()} / night
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn-subtle-sm"
                    onClick={() => onLocateHotel(hotel)}
                  >
                    <Building2 size={13} />
                    Show on Map
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Road Trip & Driving Cheat Sheet (from Notion) */}
      {trip.guides.length > 0 && (
        <section className="panel-card">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Road Trip & Field Notes (From Notion)</span>
              <h2 className="card-heading">Nissan Kicks e-POWER & Japan Driving Cheat Sheet</h2>
            </div>
            {transportExpenses > 0 && (
              <div className="metric-pill">
                <Car size={14} />
                Car Rental:{' '}
                <strong>HK${transportExpenses.toLocaleString('en-US')}</strong>
              </div>
            )}
          </div>

          <div className="guides-accordion">
            {trip.guides.map((guide) => {
              const isOpen = openGuideId === guide.id;
              return (
                <div key={guide.id} className={`guide-item ${isOpen ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="guide-trigger"
                    onClick={() => setOpenGuideId(isOpen ? null : guide.id)}
                  >
                    <div className="guide-trigger-left">
                      <span className="guide-badge">
                        <Fuel size={12} />
                        {guide.badge}
                      </span>
                      <strong>{guide.title}</strong>
                    </div>
                    {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {isOpen && (
                    <ul className="guide-bullets">
                      {guide.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
