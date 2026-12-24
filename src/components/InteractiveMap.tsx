import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ItineraryStop, Trip } from '../types/travel';

interface InteractiveMapProps {
  trip: Trip;
  activeDay: number;
  selectedStopId: string | null;
  onSelectStop: (stop: ItineraryStop, dayNumber: number) => void;
  onSelectDay: (dayNumber: number) => void;
}

const CATEGORY_EMOJI: Record<ItineraryStop['category'], string> = {
  flight: '✈',
  hotel: '⌂',
  museum: '◈',
  sight: '★',
  food: '◉',
  shopping: '◆',
  transport: '▸',
  ferry: '⚓',
  cycle: '◎',
};

export function InteractiveMap({
  trip,
  activeDay,
  selectedStopId,
  onSelectStop,
  onSelectDay,
}: InteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [34.42, 133.22],
      zoom: 9,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-draw day routes and pins whenever trip or activeDay changes
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    const visibleDays =
      activeDay === 0 ? trip.days : trip.days.filter((d) => d.dayNumber === activeDay);

    const boundsPoints: L.LatLngExpression[] = [];

    for (const day of visibleDays) {
      // Exclude far-away home airport (HKG) from regional map bounds unless only flights exist
      const localStops = day.stops.filter((s) => !(s.category === 'flight' && s.name.includes('HKG')));
      const routeStops = localStops.length > 0 ? localStops : day.stops;

      const coords: L.LatLngExpression[] = routeStops.map((s) => [s.lat, s.lng]);
      if (coords.length > 1) {
        L.polyline(coords, {
          color: day.color,
          weight: activeDay === 0 ? 3.2 : 4.2,
          opacity: 0.82,
          dashArray: day.primaryVehicle === 'ferry' ? '7 6' : undefined,
        }).addTo(layerGroup);
      }

      routeStops.forEach((stop, index) => {
        boundsPoints.push([stop.lat, stop.lng]);
        const isSelected = stop.id === selectedStopId;
        const symbol = CATEGORY_EMOJI[stop.category] ?? '•';

        const icon = L.divIcon({
          className: 'atlas-map-pin-wrap',
          html: `
            <div class="atlas-map-pin ${isSelected ? 'is-selected' : ''}" style="--pin-color:${day.color}">
              <span class="pin-day">D${day.dayNumber}</span>
              <span class="pin-idx">${index + 1}</span>
              <span class="pin-sym">${symbol}</span>
            </div>
          `,
          iconSize: [44, 28],
          iconAnchor: [22, 14],
        });

        const marker = L.marker([stop.lat, stop.lng], { icon }).addTo(layerGroup);
        const costBadge = stop.costHkd
          ? `<div class="map-popup-cost">HK$${stop.costHkd.toLocaleString('en-US', { minimumFractionDigits: stop.costHkd % 1 === 0 ? 0 : 2 })}</div>`
          : '';
        marker.bindPopup(`
          <div class="map-popup">
            <div class="map-popup-kicker">Day ${day.dayNumber} · ${stop.time} · ${stop.area}</div>
            <div class="map-popup-title">${stop.name}</div>
            ${stop.englishName && stop.englishName !== stop.name ? `<div class="map-popup-sub">${stop.englishName}</div>` : ''}
            ${costBadge}
            ${stop.note ? `<p class="map-popup-note">${stop.note}</p>` : ''}
          </div>
        `);

        marker.on('click', () => {
          onSelectStop(stop, day.dayNumber);
        });

        markersByIdRef.current.set(stop.id, marker);
      });
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [42, 42],
        maxZoom: 14,
        animate: true,
      });
    }
  }, [trip, activeDay, selectedStopId]);

  // Smooth flyTo when user clicks a specific stop in the itinerary
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStopId) return;
    const marker = markersByIdRef.current.get(selectedStopId);
    if (marker) {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 13), { duration: 0.75 });
      marker.openPopup();
    }
  }, [selectedStopId]);

  return (
    <div className="map-card">
      <div className="map-card-header">
        <div>
          <span className="section-kicker">Interactive Geographic Map</span>
          <h2 className="card-heading">Route & Pinned Locations</h2>
        </div>
        <div className="map-filter-row">
          <button
            type="button"
            className={`mini-pill ${activeDay === 0 ? 'active' : ''}`}
            onClick={() => onSelectDay(0)}
          >
            All Days
          </button>
          {trip.days.map((d) => (
            <button
              key={d.dayNumber}
              type="button"
              className={`mini-pill ${activeDay === d.dayNumber ? 'active' : ''}`}
              onClick={() => onSelectDay(d.dayNumber)}
            >
              <span className="day-dot" style={{ background: d.color }} />
              D{d.dayNumber}
            </button>
          ))}
        </div>
      </div>

      <div ref={containerRef} className="leaflet-mount" />
    </div>
  );
}
