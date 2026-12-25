import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Compass, Globe2, MapPin, Play, Square } from 'lucide-react';
import { getCleanVectorStyle } from '../lib/mapStyle';
import { buildFlightRouteCoords, calcBearing } from './FlightGlobeMap';
import type { ItineraryStop, Trip } from '../types/travel';

interface BeenMapPageProps {
  trips: Trip[];
  activeTrip: Trip;
  onSelectTrip: (tripId: string) => void;
  onOpenTripDay: (tripId: string, dayNumber: number) => void;
}

type AtlasMode = 'world' | 'trip';

interface TripStopPoint {
  stop: ItineraryStop;
  dayNumber: number;
  dayDate: string;
  dayColor: string;
  dayRegion: string;
}

const TRIP_ACCENTS = ['#D95D39', '#2A7B76', '#3B82F6', '#8B5CF6', '#D97706'];

function shortTripName(trip: Trip): string {
  return trip.title.split('·')[0].trim();
}

function getLocalStopsForTrip(trip: Trip): TripStopPoint[] {
  const out: TripStopPoint[] = [];
  for (const day of trip.days) {
    for (const stop of day.stops) {
      if (stop.category === 'flight' && stop.name.includes('HKG')) continue;
      if (Math.abs(stop.lat - 22.308) < 0.05 && Math.abs(stop.lng - 113.9185) < 0.05) continue;
      out.push({
        stop,
        dayNumber: day.dayNumber,
        dayDate: day.date.slice(5),
        dayColor: day.color,
        dayRegion: day.region,
      });
    }
  }
  return out;
}

function stopEmoji(stop: ItineraryStop): string {
  const n = stop.name.toLowerCase();
  if (n.includes('proposal') || n.includes('💍')) return '💍';
  if (n.includes('lonely tree') || n.includes('聖誕樹')) return '🎄';
  if (n.includes('snowboard') || n.includes('ski')) return '🏂';
  if (n.includes('藻岩山') || n.includes('moiwa')) return '⛄';
  if (n.includes('羊蹄山') || n.includes('yotei')) return '🏔️';
  if (n.includes('nikka') || n.includes('ニッカ')) return '🥃';
  if (n.includes('雪祭') || n.includes('snow')) return '❄️';
  if (n.includes('penguin')) return '🐧';
  if (n.includes('apostles')) return '🌊';
  if (n.includes('pumpkin') || n.includes('南瓜')) return '🎃';
  if (n.includes('cat') || n.includes('貓')) return '🐱';
  if (stop.category === 'hotel') return '🏨';
  if (stop.category === 'food') return '🍜';
  if (stop.category === 'flight') return '✈️';
  if (stop.category === 'ferry') return '⛴️';
  if (stop.category === 'transport') return '🚗';
  if (stop.category === 'shopping') return '🛍️';
  return '📍';
}

function tripPureTotal(trip: Trip): number {
  return trip.expenses
    .filter((e) => !e.isOptionalTripCost)
    .reduce((sum, e) => sum + e.amountHkd, 0);
}

export function BeenMapPage({
  trips,
  activeTrip,
  onSelectTrip,
  onOpenTripDay,
}: BeenMapPageProps) {
  const [mode, setMode] = useState<AtlasMode>('world');
  const [filterDay, setFilterDay] = useState<'all' | number>('all');
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayCaption, setReplayCaption] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const replayRafRef = useRef<number>(0);
  const replayMarkerRef = useRef<maplibregl.Marker | null>(null);

  const worldStats = useMemo(() => {
    const countries = new Set(trips.map((t) => t.country.trim())).size;
    const totalDays = trips.reduce((sum, t) => sum + t.days.length, 0);
    const totalPlaces = trips.reduce((sum, t) => sum + getLocalStopsForTrip(t).length, 0);
    const totalKm = trips.reduce(
      (sum, t) => sum + t.flights.reduce((fs, fl) => fs + (fl.distanceKm || 0), 0),
      0,
    );
    return { countries, totalDays, totalPlaces, totalKm };
  }, [trips]);

  const activeTripPoints = useMemo(() => getLocalStopsForTrip(activeTrip), [activeTrip]);

  const visiblePoints = useMemo(() => {
    if (filterDay === 'all') return activeTripPoints;
    return activeTripPoints.filter((p) => p.dayNumber === filterDay);
  }, [activeTripPoints, filterDay]);

  const stopReplay = () => {
    if (replayRafRef.current) {
      cancelAnimationFrame(replayRafRef.current);
      replayRafRef.current = 0;
    }
    replayMarkerRef.current?.remove();
    replayMarkerRef.current = null;
    setIsReplaying(false);
    setReplayCaption(null);
  };

  useEffect(() => {
    setFilterDay('all');
    stopReplay();
  }, [activeTrip.id, mode]);

  // Build & manage MapLibre 3D World Globe OR Full-Trip 3D Pin Map
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    let disposed = false;
    let globeRaf = 0;
    let map: maplibregl.Map | null = null;
    const markers: maplibregl.Marker[] = [];

    stopReplay();
    maplibregl.setWorkerUrl('/assets/maplibre-gl-worker.mjs');

    (async () => {
      const style = await getCleanVectorStyle(mode === 'world');
      if (disposed || !mapContainerRef.current) return;

      if (mode === 'world') {
        map = new maplibregl.Map({
          container: mapContainerRef.current,
          style,
          center: [128, 12],
          zoom: 1.75,
          pitch: 16,
          attributionControl: false,
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

        // Home Base Pin (Hong Kong HKG)
        const homeEl = document.createElement('div');
        homeEl.className = 'atlas-home-pin';
        homeEl.innerHTML = `<span class="atlas-home-pulse"></span><span class="atlas-home-tag">🏠 HKG</span>`;
        markers.push(
          new maplibregl.Marker({ element: homeEl, anchor: 'center' })
            .setLngLat([113.9185, 22.308])
            .addTo(map),
        );

        const animatedPlanes: Array<{
          marker: maplibregl.Marker;
          inner: HTMLDivElement;
          coords: [number, number][];
          phase: number;
          speed: number;
        }> = [];

        const tripArcFeatures = trips.map((trip, idx) => {
          const color = TRIP_ACCENTS[idx % TRIP_ACCENTS.length];
          const leg = trip.flights[0];
          const fromCoord: [number, number] = leg ? [leg.from.lng, leg.from.lat] : [113.9185, 22.308];
          const localPts = getLocalStopsForTrip(trip);
          const fallbackDest: [number, number] =
            localPts.length > 0 ? [localPts[0].stop.lng, localPts[0].stop.lat] : [139.69, 35.68];
          const toCoord: [number, number] = leg ? [leg.to.lng, leg.to.lat] : fallbackDest;
          const fromCode = leg?.from.code ?? 'HKG';
          const toCode = leg?.to.code ?? 'DST';
          const coords = buildFlightRouteCoords(fromCode, toCode, fromCoord, toCoord);

          // Destination Pin Card on Globe
          const destEl = document.createElement('button');
          destEl.type = 'button';
          destEl.className = `atlas-world-pin ${trip.id === activeTrip.id ? 'is-active' : ''}`;
          destEl.style.setProperty('--pin-accent', color);
          destEl.innerHTML = `
            <span class="awp-dot"></span>
            <span class="awp-name">${shortTripName(trip)}</span>
            <span class="awp-count">${localPts.length}</span>
          `;

          const popupEl = document.createElement('div');
          popupEl.className = 'atlas-popup-card';
          const totalCost = Math.round(tripPureTotal(trip)).toLocaleString();
          popupEl.innerHTML = `
            <div class="apc-eyebrow">${trip.country} · ${trip.startDate.slice(0, 4)}</div>
            <strong>${trip.title}</strong>
            <div class="apc-meta">${trip.days.length} days · ${localPts.length} places · HK$${totalCost}</div>
            <div class="apc-actions">
              <button type="button" class="apc-btn-primary">Zoom Into Pins →</button>
            </div>
          `;
          const zoomBtn = popupEl.querySelector('.apc-btn-primary');
          zoomBtn?.addEventListener('click', () => {
            onSelectTrip(trip.id);
            setMode('trip');
          });

          const popup = new maplibregl.Popup({ offset: 18, maxWidth: '240px' }).setDOMContent(popupEl);

          const isSouthJapan = toCoord[1] > 28 && toCoord[1] < 38;
          markers.push(
            new maplibregl.Marker({
              element: destEl,
              anchor: isSouthJapan ? 'top' : 'bottom',
              offset: isSouthJapan ? [0, 8] : [0, -6],
            })
              .setLngLat(toCoord)
              .setPopup(popup)
              .addTo(map!),
          );

          // Animated Mini Airplane on each arc
          const planeEl = document.createElement('div');
          planeEl.className = 'flight-plane-marker';
          const inner = document.createElement('div');
          inner.style.width = '22px';
          inner.style.height = '22px';
          inner.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="#FFFFFF" stroke="#14213D" stroke-width="1.4"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>`;
          planeEl.appendChild(inner);
          const pMarker = new maplibregl.Marker({ element: planeEl, anchor: 'center' })
            .setLngLat(coords[0])
            .addTo(map!);
          markers.push(pMarker);

          animatedPlanes.push({
            marker: pMarker,
            inner,
            coords,
            phase: idx * 0.31,
            speed: 0.00012 + idx * 0.000015,
          });

          return {
            id: trip.id,
            color,
            coords,
          };
        });

        map.on('load', () => {
          if (!map || disposed) return;
          for (const arc of tripArcFeatures) {
            const srcId = `world-arc-${arc.id}`;
            if (!map.getSource(srcId)) {
              map.addSource(srcId, {
                type: 'geojson',
                data: {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: arc.coords },
                },
              });
              map.addLayer({
                id: `${srcId}-glow`,
                type: 'line',
                source: srcId,
                paint: {
                  'line-color': arc.color,
                  'line-width': 6,
                  'line-opacity': 0.22,
                },
              });
              map.addLayer({
                id: `${srcId}-line`,
                type: 'line',
                source: srcId,
                paint: {
                  'line-color': arc.color,
                  'line-width': 2.8,
                  'line-dasharray': [2.2, 1.4],
                },
              });
            }
          }

          const animate = (now: number) => {
            if (disposed) return;
            for (const ap of animatedPlanes) {
              const u = (now * ap.speed + ap.phase) % 1;
              const idx = Math.min(ap.coords.length - 2, Math.floor(u * (ap.coords.length - 1)));
              const frac = u * (ap.coords.length - 1) - idx;
              const a = ap.coords[idx];
              const b = ap.coords[idx + 1];
              const lng = a[0] + (b[0] - a[0]) * frac;
              const lat = a[1] + (b[1] - a[1]) * frac;
              ap.marker.setLngLat([lng, lat]);
              ap.inner.style.transform = `rotate(${calcBearing(a, b)}deg)`;
            }
            globeRaf = requestAnimationFrame(animate);
          };
          globeRaf = requestAnimationFrame(animate);
        });
      } else {
        // ============================================================
        // INSIDE-TRIP FULL 3D PIN MAP (ALL DAYS & ALL SPOTS ON ONE MAP)
        // ============================================================
        const pts = visiblePoints.length > 0 ? visiblePoints : activeTripPoints;
        const first = pts[0];
        map = new maplibregl.Map({
          container: mapContainerRef.current,
          style,
          center: first ? [first.stop.lng, first.stop.lat] : [141.35, 43.06],
          zoom: 8.5,
          pitch: 42,
          bearing: -10,
          attributionControl: false,
        });
        mapRef.current = map;
        map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

        // Deduplicate pins that sit on identical coordinates (e.g. same hotel check-in/out)
        const coordCount = new Map<string, number>();

        pts.forEach((pt) => {
          const key = `${pt.stop.lat.toFixed(4)},${pt.stop.lng.toFixed(4)}`;
          const dupIdx = coordCount.get(key) ?? 0;
          coordCount.set(key, dupIdx + 1);
          // Slight fan offset if two stops share identical coordinates so both remain clickable
          const offsetLng = dupIdx > 0 ? (dupIdx % 2 === 0 ? 1 : -1) * 0.0018 * Math.ceil(dupIdx / 2) : 0;
          const offsetLat = dupIdx > 0 ? 0.0012 * dupIdx : 0;

          const pin = document.createElement('button');
          pin.type = 'button';
          pin.className = 'atlas-trip-pin';
          pin.style.setProperty('--pin-color', pt.dayColor);
          pin.title = `D${pt.dayNumber} · ${pt.stop.name}`;
          pin.innerHTML = `
            <span class="atp-emoji">${stopEmoji(pt.stop)}</span>
            <span class="atp-day">D${pt.dayNumber}</span>
          `;

          const popupEl = document.createElement('div');
          popupEl.className = 'atlas-popup-card';
          const costHtml =
            pt.stop.costHkd && pt.stop.costHkd > 0
              ? ` · HK$${pt.stop.costHkd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
              : '';
          popupEl.innerHTML = `
            <div class="apc-eyebrow" style="color:${pt.dayColor}">DAY ${pt.dayNumber} · ${pt.dayDate} · ${pt.stop.time}</div>
            <strong>${pt.stop.name}</strong>
            <div class="apc-meta">${pt.stop.area}${costHtml}</div>
            <div class="apc-actions">
              <button type="button" class="apc-btn-primary">Open D${pt.dayNumber} 3D →</button>
              <a class="apc-btn-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${pt.stop.name} ${pt.stop.area}`,
              )}" target="_blank" rel="noopener noreferrer">Maps ↗</a>
            </div>
          `;
          popupEl.querySelector('.apc-btn-primary')?.addEventListener('click', () => {
            onOpenTripDay(activeTrip.id, pt.dayNumber);
          });

          markers.push(
            new maplibregl.Marker({ element: pin, anchor: 'bottom' })
              .setLngLat([pt.stop.lng + offsetLng, pt.stop.lat + offsetLat])
              .setPopup(new maplibregl.Popup({ offset: 18, maxWidth: '250px' }).setDOMContent(popupEl))
              .addTo(map!),
          );
        });

        map.on('load', () => {
          if (!map || disposed) return;

          // Overall connected journey spine (subtle dashed trail linking day to day)
          if (pts.length > 1) {
            map.addSource('trip-full-trail', {
              type: 'geojson',
              data: {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: pts.map((p) => [p.stop.lng, p.stop.lat]),
                },
              },
            });
            map.addLayer({
              id: 'trip-full-trail-line',
              type: 'line',
              source: 'trip-full-trail',
              paint: {
                'line-color': '#14213D',
                'line-width': 2.5,
                'line-opacity': 0.28,
                'line-dasharray': [2, 2],
              },
            });
          }

          // Per-day vibrant colored routes
          const daysToDraw =
            filterDay === 'all'
              ? activeTrip.days
              : activeTrip.days.filter((d) => d.dayNumber === filterDay);

          for (const d of daysToDraw) {
            const dPts = pts.filter((p) => p.dayNumber === d.dayNumber);
            if (dPts.length < 2) continue;
            const srcId = `trip-day-line-${d.dayNumber}`;
            map.addSource(srcId, {
              type: 'geojson',
              data: {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: dPts.map((p) => [p.stop.lng, p.stop.lat]),
                },
              },
            });
            map.addLayer({
              id: `${srcId}-stroke`,
              type: 'line',
              source: srcId,
              paint: {
                'line-color': d.color,
                'line-width': 4,
                'line-opacity': 0.88,
              },
            });
          }

          if (pts.length > 1) {
            const bounds = new maplibregl.LngLatBounds();
            pts.forEach((p) => bounds.extend([p.stop.lng, p.stop.lat]));
            map.fitBounds(bounds, {
              padding: { top: 64, bottom: 56, left: 44, right: 44 },
              maxZoom: 14,
              pitch: 40,
              bearing: -8,
              duration: 0,
            });
          }
        });
      }
    })();

    return () => {
      disposed = true;
      if (globeRaf) cancelAnimationFrame(globeRaf);
      stopReplay();
      markers.forEach((m) => m.remove());
      map?.remove();
      mapRef.current = null;
    };
  }, [mode, trips, activeTrip, filterDay]);

  const toggleReplay = () => {
    if (isReplaying) {
      stopReplay();
      const map = mapRef.current;
      if (map && visiblePoints.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        visiblePoints.forEach((p) => bounds.extend([p.stop.lng, p.stop.lat]));
        map.fitBounds(bounds, {
          padding: { top: 64, bottom: 56, left: 44, right: 44 },
          maxZoom: 14,
          pitch: 40,
          duration: 900,
        });
      }
      return;
    }

    const map = mapRef.current;
    const pts = visiblePoints;
    if (!map || pts.length < 2) return;

    setIsReplaying(true);

    const beacon = document.createElement('div');
    beacon.className = 'atlas-replay-beacon';
    beacon.textContent = '🧭';
    const marker = new maplibregl.Marker({ element: beacon, anchor: 'center' })
      .setLngLat([pts[0].stop.lng, pts[0].stop.lat])
      .addTo(map);
    replayMarkerRef.current = marker;

    const totalSegs = pts.length - 1;
    const msPerSeg = Math.max(550, Math.min(1100, 14000 / totalSegs));
    const startTime = performance.now();
    let lastShownIdx = -1;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const totalDuration = totalSegs * msPerSeg;
      const progress = Math.min(1, elapsed / totalDuration);
      const rawIdx = progress * totalSegs;
      const idx = Math.min(totalSegs - 1, Math.floor(rawIdx));
      const frac = rawIdx - idx;

      const a = pts[idx];
      const b = pts[idx + 1];
      const lng = a.stop.lng + (b.stop.lng - a.stop.lng) * frac;
      const lat = a.stop.lat + (b.stop.lat - a.stop.lat) * frac;

      marker.setLngLat([lng, lat]);
      map.easeTo({ center: [lng, lat], pitch: 48, duration: 120, easing: (t) => t });

      if (idx !== lastShownIdx) {
        lastShownIdx = idx;
        const cur = frac > 0.5 ? b : a;
        setReplayCaption(`D${cur.dayNumber} · ${stopEmoji(cur.stop)} ${cur.stop.name}`);
      }

      if (progress < 1) {
        replayRafRef.current = requestAnimationFrame(step);
      } else {
        const last = pts[pts.length - 1];
        setReplayCaption(`D${last.dayNumber} · ${stopEmoji(last.stop)} ${last.stop.name}`);
        window.setTimeout(() => {
          stopReplay();
        }, 1200);
      }
    };

    replayRafRef.current = requestAnimationFrame(step);
  };

  return (
    <div className="page-stack">
      {/* Clean Minimal Top Row: World vs Inside-Trip Mode Toggle */}
      <div className="atlas-head-row">
        <div className="atlas-mode-tabs" role="tablist" aria-label="Map view">
          <button
            id="btn-atlas-world"
            type="button"
            role="tab"
            aria-selected={mode === 'world'}
            className={`atlas-mode-btn ${mode === 'world' ? 'active' : ''}`}
            onClick={() => setMode('world')}
          >
            <Globe2 size={15} />
            World
          </button>
          <button
            id="btn-atlas-trip"
            type="button"
            role="tab"
            aria-selected={mode === 'trip'}
            className={`atlas-mode-btn ${mode === 'trip' ? 'active' : ''}`}
            onClick={() => setMode('trip')}
          >
            <MapPin size={15} />
            {shortTripName(activeTrip)}
          </button>
        </div>

        {/* Quick Trip Switcher Pills inside the Map page */}
        <div className="atlas-trip-pills">
          {trips.map((t, idx) => (
            <button
              key={t.id}
              id={`btn-atlas-select-${t.id}`}
              type="button"
              className={`atlas-trip-chip ${t.id === activeTrip.id ? 'active' : ''}`}
              onClick={() => {
                onSelectTrip(t.id);
                setMode('trip');
              }}
            >
              <span
                className="day-dot"
                style={{ background: TRIP_ACCENTS[idx % TRIP_ACCENTS.length] }}
              />
              {shortTripName(t)}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3D Map Card (Globe in World Mode / Full Multi-Day 3D Pin Map in Trip Mode) */}
      <div className="atlas-stage-card">
        <div ref={mapContainerRef} className="atlas-map-canvas" />

        {/* Bottom-left compact live label */}
        <div className="hero3d-label">
          <span className="hero3d-sub">
            {mode === 'world'
              ? `${worldStats.countries} COUNTRIES · ${trips.length} TRIPS`
              : `${activeTrip.country.toUpperCase()} · ${visiblePoints.length} PINS`}
          </span>
          <strong>
            {replayCaption ??
              (mode === 'world'
                ? 'Where I’ve Been'
                : `${activeTrip.title}`)}
          </strong>
        </div>

        {/* Top-right Replay button in Inside-Trip Mode */}
        {mode === 'trip' && visiblePoints.length > 1 && (
          <div className="hero3d-controls">
            <button
              id="btn-replay-trip"
              type="button"
              className={`h3d-pill-btn ${isReplaying ? 'active' : ''}`}
              onClick={toggleReplay}
            >
              {isReplaying ? <Square size={12} /> : <Play size={13} />}
              <span>{isReplaying ? 'Stop' : 'Replay'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Context Bar below map: Passport Stats in World Mode OR Day Filter Chips in Trip Mode */}
      {mode === 'world' ? (
        <>
          <div className="atlas-stats-bar">
            <div className="atlas-stat">
              <strong>{trips.length}</strong>
              <span>Trips</span>
            </div>
            <div className="atlas-stat">
              <strong>{worldStats.countries}</strong>
              <span>Countries</span>
            </div>
            <div className="atlas-stat">
              <strong>{worldStats.totalDays}</strong>
              <span>Days</span>
            </div>
            <div className="atlas-stat">
              <strong>{worldStats.totalPlaces}</strong>
              <span>Places</span>
            </div>
            <div className="atlas-stat">
              <strong>{worldStats.totalKm.toLocaleString()}</strong>
              <span>km Flown</span>
            </div>
          </div>

          <section className="clean-card">
            <div className="day-cards-grid atlas-trip-grid">
              {trips.map((t, idx) => {
                const count = getLocalStopsForTrip(t).length;
                const accent = TRIP_ACCENTS[idx % TRIP_ACCENTS.length];
                return (
                  <button
                    key={t.id}
                    type="button"
                    className="day-mini-card"
                    onClick={() => {
                      onSelectTrip(t.id);
                      setMode('trip');
                    }}
                  >
                    <div className="day-mini-top">
                      <span className="day-dot" style={{ background: accent }} />
                      <span className="day-mini-num">{t.country}</span>
                      <span className="day-mini-date">{t.startDate.slice(0, 7)}</span>
                    </div>
                    <strong>{t.title}</strong>
                    <div className="day-mini-foot">
                      <span>
                        {t.days.length}d · {count} pins
                      </span>
                      <Compass size={13} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <div className="atlas-day-filter-bar" role="group" aria-label="Filter trip days">
          <button
            id="btn-atlas-day-all"
            type="button"
            className={`page-pill ${filterDay === 'all' ? 'active' : ''}`}
            onClick={() => setFilterDay('all')}
          >
            All ({activeTripPoints.length})
          </button>
          {activeTrip.days.map((d) => {
            const cnt = activeTripPoints.filter((p) => p.dayNumber === d.dayNumber).length;
            if (cnt === 0) return null;
            return (
              <button
                key={d.dayNumber}
                id={`btn-atlas-day-${d.dayNumber}`}
                type="button"
                className={`page-pill ${filterDay === d.dayNumber ? 'active' : ''}`}
                onClick={() => setFilterDay(d.dayNumber)}
              >
                <span className="day-dot" style={{ background: d.color }} />
                D{d.dayNumber} · {d.region}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
