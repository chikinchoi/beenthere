import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plus,
} from 'lucide-react';
import type { ItineraryDay, ItineraryStop, PhotoMemory, StopCategory, Trip } from '../types/travel';
import { HighlightStage3D } from './HighlightStage3D';

interface DayPageProps {
  trip: Trip;
  day: ItineraryDay;
  photos: PhotoMemory[];
  onGoDay: (dayNumber: number) => void;
  onAddStop: (dayNumber: number, stop: Omit<ItineraryStop, 'id'>) => void;
  onUploadPhotoForStop: (dayNumber: number, stopId: string, files: FileList) => void;
  onOpenLightbox: (photo: PhotoMemory) => void;
}

export function DayPage({
  trip,
  day,
  photos,
  onGoDay,
  onAddStop,
  onUploadPhotoForStop,
  onOpenLightbox,
}: DayPageProps) {
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [showAddStop, setShowAddStop] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTime, setNewTime] = useState('14:00');
  const [newCost, setNewCost] = useState('');
  const [newCat, setNewCat] = useState<StopCategory>('sight');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const fileTargetRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stay = trip.hotels.find((h) => h.id === day.stayId);
  const dayPhotos = photos.filter((p) => p.dayNumber === day.dayNumber);

  // Build / refresh single-day Leaflet map
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    markersRef.current.clear();

    const map = L.map(el, {
      center: [34.42, 133.22],
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;

    const localStops = day.stops.filter((s) => !(s.category === 'flight' && s.name.includes('HKG')));
    const pts = localStops.length > 0 ? localStops : day.stops;
    const latlngs: L.LatLngExpression[] = [];

    pts.forEach((stop, idx) => {
      latlngs.push([stop.lat, stop.lng]);
      const icon = L.divIcon({
        className: 'atlas-map-pin-wrap',
        html: `<div class="atlas-map-pin" style="--pin-color:${day.color}">${idx + 1}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      const marker = L.marker([stop.lat, stop.lng], { icon }).addTo(map);
      marker.bindPopup(`<strong>${stop.name}</strong><br/><span>${stop.time}</span>`);
      marker.on('click', () => setSelectedStopId(stop.id));
      markersRef.current.set(stop.id, marker);
    });

    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: day.color, weight: 3.5, opacity: 0.85 }).addTo(map);
      map.fitBounds(L.latLngBounds(latlngs), { padding: [32, 32], maxZoom: 15 });
    } else if (latlngs.length === 1) {
      map.setView(latlngs[0], 14);
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [day]);

  const handleSelectStop = (stop: ItineraryStop) => {
    setSelectedStopId(stop.id);
    const map = mapRef.current;
    const marker = markersRef.current.get(stop.id);
    if (map && marker) {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: 0.6 });
      marker.openPopup();
    }
  };

  const handleSubmitStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const refStop = day.stops[day.stops.length - 1];
    onAddStop(day.dayNumber, {
      time: newTime || '12:00',
      name: newName.trim(),
      area: day.region,
      category: newCat,
      lat: refStop ? refStop.lat + 0.002 : 34.395,
      lng: refStop ? refStop.lng + 0.002 : 132.455,
      costHkd: newCost ? Number(newCost) : undefined,
      status: 'visited',
    });
    setNewName('');
    setNewCost('');
    setShowAddStop(false);
  };

  return (
    <div className="simple-page">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0 && fileTargetRef.current) {
            onUploadPhotoForStop(day.dayNumber, fileTargetRef.current, files);
          }
          e.target.value = '';
        }}
      />

      {/* Minimal Day Header */}
      <header className="day-head">
        <div>
          <span className="eyebrow" style={{ color: day.color }}>
            Day {day.dayNumber} · {day.weekday} {day.date.slice(5)}
          </span>
          <h1 className="page-h1">{day.region}</h1>
        </div>

        <div className="day-arrows">
          <button
            type="button"
            className="circle-nav-btn"
            disabled={day.dayNumber <= 1}
            onClick={() => onGoDay(day.dayNumber - 1)}
            aria-label="Previous day"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="circle-nav-btn"
            disabled={day.dayNumber >= trip.days.length}
            onClick={() => onGoDay(day.dayNumber + 1)}
            aria-label="Next day"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </header>

      {/* Dedicated Single-Spot 3D Model */}
      <HighlightStage3D trip={trip} pageId={day.dayNumber} />

      {/* Compact Hotel Pill (1 line, no extra text) */}
      {stay && (
        <div className="stay-strip">
          <div className="stay-strip-left">
            <Building2 size={15} />
            <strong>{stay.name}</strong>
          </div>
          <span className="mono-amount">
            HK${stay.priceHkd.toLocaleString('en-US', {
              minimumFractionDigits: stay.priceHkd % 1 === 0 ? 0 : 2,
            })}
          </span>
        </div>
      )}

      {/* Stops + Compact Day Map Split */}
      <div className="day-grid">
        <section className="clean-card">
          <div className="clean-card-head">
            <h2>Route ({day.stops.length})</h2>
            <button
              type="button"
              className="mini-action-btn"
              onClick={() => setShowAddStop((v) => !v)}
            >
              <Plus size={14} />
              Add
            </button>
          </div>

          {showAddStop && (
            <form className="compact-form" onSubmit={handleSubmitStop}>
              <input
                type="text"
                placeholder="Spot name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <div className="compact-form-row">
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                />
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as StopCategory)}
                >
                  <option value="sight">Sight</option>
                  <option value="museum">Museum</option>
                  <option value="food">Food</option>
                  <option value="hotel">Hotel</option>
                  <option value="shopping">Shop</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="HK$ (opt)"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                />
              </div>
              <button type="submit" className="btn-primary-sm">
                Save
              </button>
            </form>
          )}

          <ol className="min-stops">
            {day.stops.map((stop, idx) => {
              const stopPhotos = dayPhotos.filter((p) => p.stopId === stop.id);
              return (
                <li
                  key={stop.id}
                  className={`min-stop-row ${selectedStopId === stop.id ? 'is-selected' : ''}`}
                  onClick={() => handleSelectStop(stop)}
                >
                  <span className="min-stop-num" style={{ background: day.color }}>
                    {idx + 1}
                  </span>
                  <span className="min-stop-time">{stop.time}</span>
                  <div className="min-stop-main">
                    <strong>{stop.name}</strong>
                    {stopPhotos.length > 0 && (
                      <div
                        className="min-photo-row"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {stopPhotos.map((ph) => (
                          <button
                            key={ph.id}
                            type="button"
                            className="min-photo-thumb"
                            onClick={() => onOpenLightbox(ph)}
                          >
                            <img src={ph.dataUrl} alt={ph.caption || stop.name} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {stop.costHkd !== undefined && (
                    <span className="min-price">
                      HK${stop.costHkd.toLocaleString('en-US', {
                        minimumFractionDigits: stop.costHkd % 1 === 0 ? 0 : 2,
                      })}
                    </span>
                  )}
                  <button
                    type="button"
                    className="cam-icon-btn"
                    title="Add photo"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileTargetRef.current = stop.id;
                      fileInputRef.current?.click();
                    }}
                  >
                    <Camera size={14} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="clean-card map-box-card">
          <div className="clean-card-head">
            <h2>
              <MapPin size={15} /> Map
            </h2>
          </div>
          <div ref={mapContainerRef} className="day-leaflet-map" />
        </section>
      </div>
    </div>
  );
}
