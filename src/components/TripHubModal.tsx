import { useRef, useState } from 'react';
import { Download, Globe2, Plane, Plus, Upload, X } from 'lucide-react';
import { AIRPORTS } from '../data/japanHiroshimaTrip';
import type { Trip } from '../types/travel';

interface TripHubModalProps {
  trips: Trip[];
  activeTripId: string;
  onSelectTrip: (tripId: string) => void;
  onCreateTrip: (trip: Trip) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClose: () => void;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function TripHubModal({
  trips,
  activeTripId,
  onSelectTrip,
  onCreateTrip,
  onExportBackup,
  onImportBackup,
  onClose,
}: TripHubModalProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [fromCode, setFromCode] = useState('HKG');
  const [toCode, setToCode] = useState('NRT');
  const [startDate, setStartDate] = useState('2026-12-26');
  const [daysCount, setDaysCount] = useState(5);
  const [travelersText, setTravelersText] = useState('G, J');
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const from = AIRPORTS[fromCode] ?? AIRPORTS.HKG;
    const to = AIRPORTS[toCode] ?? AIRPORTS.NRT;
    const dist = haversineKm(from.lat, from.lng, to.lat, to.lng);

    const start = new Date(startDate);
    const end = new Date(start);
    end.setDate(start.getDate() + Math.max(1, daysCount) - 1);
    const endDate = end.toISOString().slice(0, 10);

    const travelers = travelersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const palette = ['#D95D39', '#2A7B76', '#C8922E', '#2B5B84', '#B84A62', '#4F6D7A'];
    const days = Array.from({ length: Math.max(1, daysCount) }, (_, idx) => {
      const d = new Date(start);
      d.setDate(start.getDate() + idx);
      const iso = d.toISOString().slice(0, 10);
      const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        dayNumber: idx + 1,
        date: iso,
        weekday,
        title: idx === 0 ? `Arrive in ${to.city}` : idx === daysCount - 1 ? `Return to ${from.city}` : `Exploring ${to.city} — Day ${idx + 1}`,
        subtitle: `${to.city}, ${to.country}`,
        region: to.city,
        color: palette[idx % palette.length],
        funnyCaption: `Day ${idx + 1} in ${to.city} — add your favorite moment here!`,
        primaryVehicle: idx === 0 || idx === daysCount - 1 ? ('flight' as const) : ('walk' as const),
        stops:
          idx === 0
            ? [
                {
                  id: `trip-new-d1-s1-${Date.now()}`,
                  time: '10:00',
                  name: `${to.code} · ${to.name}`,
                  englishName: `Touchdown ${to.city}`,
                  area: to.city,
                  category: 'flight' as const,
                  transitToHere: 'flight' as const,
                  lat: to.lat,
                  lng: to.lng,
                  note: `Arrived from ${from.city} (${dist.toLocaleString()} km).`,
                  status: 'planned' as const,
                },
              ]
            : [],
      };
    });

    const newTrip: Trip = {
      id: `trip-${to.code.toLowerCase()}-${Date.now()}`,
      title: title.trim() || `${to.city} Adventure`,
      subtitle: subtitle.trim() || `${daysCount}-Day ${to.country} Escape`,
      country: to.country,
      countryCode: to.code.slice(0, 2),
      startDate,
      endDate,
      travelers: travelers.length > 0 ? travelers : ['Me'],
      homeCurrency: 'HKD',
      localCurrency: 'JPY',
      exchangeRateHint: 19.6,
      accentColor: '#2A7B76',
      hasSetoDiorama: false,
      summaryNote: `Custom trip from ${from.city} (${from.code}) to ${to.city} (${to.code}).`,
      flights: [
        {
          id: `flt-out-${Date.now()}`,
          direction: 'outbound',
          airline: 'Direct Flight',
          flightCode: `${from.code} → ${to.code}`,
          from,
          to,
          date: startDate,
          departTime: '09:00',
          arriveTime: '14:00',
          distanceKm: dist,
        },
        {
          id: `flt-ret-${Date.now()}`,
          direction: 'return',
          airline: 'Direct Flight',
          flightCode: `${to.code} → ${from.code}`,
          from: to,
          to: from,
          date: endDate,
          departTime: '15:00',
          arriveTime: '19:30',
          distanceKm: dist,
        },
      ],
      hotels: [],
      days,
      expenses: [],
      guides: [],
    };

    onCreateTrip(newTrip);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet modal-sheet-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="section-kicker">All Your Journeys in One Atlas</span>
            <h3>RoamAtlas Passport ({trips.length} {trips.length === 1 ? 'Trip' : 'Trips'})</h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {!creating ? (
          <>
            <div className="trip-passport-grid">
              {trips.map((t) => {
                const spend = t.expenses
                  .filter((e) => !e.isOptionalTripCost)
                  .reduce((s, e) => s + e.amountHkd, 0);
                const isActive = t.id === activeTripId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`passport-card ${isActive ? 'is-active' : ''}`}
                    onClick={() => {
                      onSelectTrip(t.id);
                      onClose();
                    }}
                  >
                    <div className="passport-top">
                      <span className="passport-country">
                        <Globe2 size={13} />
                        {t.country}
                      </span>
                      <span className="passport-dates">
                        {t.startDate} → {t.endDate}
                      </span>
                    </div>
                    <strong>{t.title}</strong>
                    <p>{t.subtitle}</p>
                    <div className="passport-foot">
                      <span>{t.days.length} Days · {t.hotels.length} Stays</span>
                      <span className="mono-num">
                        HK${spend.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                      </span>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                className="passport-card passport-card-add"
                onClick={() => setCreating(true)}
              >
                <Plus size={22} />
                <strong>Add Next Trip</strong>
                <span>Plot a new 3D flight plane, itinerary & budget</span>
              </button>
            </div>

            <div className="modal-actions backup-bar">
              <button type="button" className="btn-subtle-sm" onClick={onExportBackup}>
                <Download size={14} />
                Export All Trips + Photos (JSON)
              </button>
              <button
                type="button"
                className="btn-subtle-sm"
                onClick={() => importRef.current?.click()}
              >
                <Upload size={14} />
                Import Backup JSON
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = '';
                }}
              />
            </div>
          </>
        ) : (
          <form className="create-trip-form" onSubmit={handleCreate}>
            <div className="form-row-grid">
              <label className="field-label">
                <span>Trip Name</span>
                <input
                  type="text"
                  placeholder="e.g. Tokyo & Hakone Autumn"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                <span>Subtitle</span>
                <input
                  type="text"
                  placeholder="e.g. Ramen, Onsen & Architecture"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </label>
            </div>

            <div className="form-row-grid">
              <label className="field-label">
                <span>
                  <Plane size={12} /> Origin Airport (3D Plane Takeoff)
                </span>
                <select value={fromCode} onChange={(e) => setFromCode(e.target.value)}>
                  {Object.values(AIRPORTS).map((ap) => (
                    <option key={ap.code} value={ap.code}>
                      {ap.code} — {ap.city} ({ap.country})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-label">
                <span>
                  <Plane size={12} /> Destination Airport (3D Plane Landing)
                </span>
                <select value={toCode} onChange={(e) => setToCode(e.target.value)}>
                  {Object.values(AIRPORTS).map((ap) => (
                    <option key={ap.code} value={ap.code}>
                      {ap.code} — {ap.city} ({ap.country})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="form-row-grid">
              <label className="field-label">
                <span>Start Date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                <span>Number of Days</span>
                <input
                  type="number"
                  min={1}
                  max={21}
                  value={daysCount}
                  onChange={(e) => setDaysCount(Number(e.target.value))}
                  required
                />
              </label>
              <label className="field-label">
                <span>Travelers (comma-separated)</span>
                <input
                  type="text"
                  value={travelersText}
                  onChange={(e) => setTravelersText(e.target.value)}
                />
              </label>
            </div>

            <div className="modal-actions">
              <button type="submit" className="btn-primary-sm">
                Create Trip & Launch 3D Globe
              </button>
              <button type="button" className="btn-ghost-sm" onClick={() => setCreating(false)}>
                Back to Passport
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
