import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Play } from 'lucide-react';
import { getCleanVectorStyle } from '../lib/mapStyle';
import type { Trip } from '../types/travel';

interface FlightGlobeMapProps {
  trip: Trip;
}

/**
 * Realistic commercial flight airway waypoints (avoiding straight ruler lines)
 * matching real-world East China Sea, Pacific jetstream, and SE Asia corridors.
 */
const REAL_AIRWAY_WAYPOINTS: Record<string, [number, number][]> = {
  'HKG-HIJ': [
    [113.9185, 22.308],  // HKG
    [118.4, 22.4],       // South of Taiwan Strait
    [123.2, 24.3],       // East of Taiwan / Ishigaki
    [127.8, 26.9],       // Okinawa corridor
    [130.9, 30.9],       // Southern Kyushu / Yakushima
    [132.9194, 34.4361], // HIJ Hiroshima
  ],
  'HKG-MEL': [
    [113.9185, 22.308],  // HKG
    [118.6, 15.1],       // West of Luzon
    [119.9, 4.4],        // Celebes Sea / Borneo
    [121.8, -5.6],       // Makassar Strait / Sulawesi
    [128.4, -13.4],      // Timor Sea
    [135.4, -23.6],      // Northern Territory / Red Centre
    [141.2, -31.9],      // Outback approach
    [144.841, -37.669],  // MEL Melbourne
  ],
  'HKG-CTS': [
    [113.9185, 22.308],  // HKG
    [119.4, 22.5],       // Bashi Channel
    [124.5, 25.5],       // East China Sea
    [130.6, 29.8],       // Amami / Pacific side
    [136.8, 33.6],       // South of Kii Peninsula (jetstream)
    [141.1, 36.8],       // Off Eastern Honshu
    [142.3, 40.3],       // Off Iwate coast
    [141.6923, 42.7752], // CTS Sapporo New Chitose
  ],
};

function catmullRomSpline(controlPts: [number, number][], segmentsPerSpan = 22): [number, number][] {
  if (controlPts.length < 2) return controlPts;
  const pts = [controlPts[0], ...controlPts, controlPts[controlPts.length - 1]];
  const out: [number, number][] = [];

  for (let i = 1; i < pts.length - 2; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2];
    for (let s = 0; s < segmentsPerSpan; s++) {
      const t = s / segmentsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([lng, lat]);
    }
  }
  out.push(controlPts[controlPts.length - 1]);
  return out;
}

export function buildFlightRouteCoords(
  fromCode: string,
  toCode: string,
  from: [number, number],
  to: [number, number],
): [number, number][] {
  const key = `${fromCode}-${toCode}`;
  if (REAL_AIRWAY_WAYPOINTS[key]) {
    return catmullRomSpline(REAL_AIRWAY_WAYPOINTS[key], 24);
  }
  // Smooth realistic curved airway fallback for custom trips
  const midLng = (from[0] + to[0]) / 2;
  const midLat = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const bend = Math.min(8, Math.hypot(dx, dy) * 0.14);
  const ctrl: [number, number] = [midLng + (dy > 0 ? bend : -bend * 0.6), midLat - (dx > 0 ? bend * 0.35 : -bend * 0.35)];
  return catmullRomSpline([from, ctrl, to], 40);
}

export function calcBearing(a: [number, number], b: [number, number]): number {
  const toRad = Math.PI / 180;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function FlightGlobeMap({ trip }: FlightGlobeMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [isReplaying, setIsReplaying] = useState(false);

  const leg = trip.flights[0];
  const fromCoord: [number, number] = leg ? [leg.from.lng, leg.from.lat] : [113.9185, 22.308];
  const toCoord: [number, number] = leg ? [leg.to.lng, leg.to.lat] : [132.9194, 34.4361];
  const fromCode = leg?.from.code ?? 'HKG';
  const toCode = leg?.to.code ?? 'HIJ';
  const distKm = leg?.distanceKm ?? 2160;

  const replayFlight = () => {
    const map = mapRef.current;
    if (!map) return;
    setIsReplaying(true);
    const mid: [number, number] = [(fromCoord[0] + toCoord[0]) / 2, (fromCoord[1] + toCoord[1]) / 2];
    map.flyTo({ center: fromCoord, zoom: 4.5, pitch: 25, duration: 900 });
    window.setTimeout(() => {
      map.flyTo({
        center: toCoord,
        zoom: 5.2,
        pitch: 32,
        bearing: 12,
        duration: 2400,
        curve: 1.45,
      });
    }, 950);
    window.setTimeout(() => {
      const span = Math.hypot(toCoord[0] - fromCoord[0], toCoord[1] - fromCoord[1]);
      map.flyTo({
        center: mid,
        zoom: span > 45 ? 1.85 : span > 25 ? 2.55 : 3.25,
        pitch: 18,
        bearing: 0,
        duration: 1400,
      });
      setIsReplaying(false);
    }, 3800);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let raf = 0;
    let map: maplibregl.Map | null = null;
    const markers: maplibregl.Marker[] = [];

    const mid: [number, number] = [(fromCoord[0] + toCoord[0]) / 2, (fromCoord[1] + toCoord[1]) / 2];
    const span = Math.hypot(toCoord[0] - fromCoord[0], toCoord[1] - fromCoord[1]);
    const initialZoom = span > 45 ? 1.85 : span > 25 ? 2.55 : 3.25;

    maplibregl.setWorkerUrl('/assets/maplibre-gl-worker.mjs');

    (async () => {
      const style = await getCleanVectorStyle(true);
      if (disposed || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: mid,
        zoom: initialZoom,
        pitch: 18,
        attributionControl: false,
      });
      mapRef.current = map;

      const arcPoints = buildFlightRouteCoords(fromCode, toCode, fromCoord, toCoord);

      const planeEl = document.createElement('div');
      planeEl.className = 'flight-plane-marker';
      planeEl.innerHTML = `
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#FFFFFF" stroke="#14213D" stroke-width="1.3">
          <path d="M12 2L14.2 9.2L21 12.2L21 14.3L14.2 12.6L14.2 18.2L17 20L17 21.5L12 20.2L7 21.5L7 20L9.8 18.2L9.8 12.6L3 14.3L3 12.2L9.8 9.2L12 2Z"/>
        </svg>
      `;
      const planeMarker = new maplibregl.Marker({ element: planeEl, rotationAlignment: 'map' })
        .setLngLat(arcPoints[0])
        .addTo(map);
      markers.push(planeMarker);

      const makeAirportEl = (code: string, isDest: boolean) => {
        const d = document.createElement('div');
        d.className = `airport-globe-tag ${isDest ? 'is-dest' : ''}`;
        d.textContent = code;
        return d;
      };

      markers.push(
        new maplibregl.Marker({ element: makeAirportEl(fromCode, false) })
          .setLngLat(fromCoord)
          .addTo(map),
        new maplibregl.Marker({ element: makeAirportEl(toCode, true) })
          .setLngLat(toCoord)
          .addTo(map),
      );

      map.on('load', () => {
        if (!map || disposed) return;
        try {
          map.setProjection({ type: 'globe' });
        } catch {
          // ignore
        }

        if (!map.getSource('flight-route')) {
          map.addSource('flight-route', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: arcPoints,
              },
            },
          });

          map.addLayer({
            id: 'flight-route-glow',
            type: 'line',
            source: 'flight-route',
            paint: {
              'line-color': '#F4C95D',
              'line-width': 7,
              'line-opacity': 0.35,
              'line-blur': 4,
            },
          });

          map.addLayer({
            id: 'flight-route-line',
            type: 'line',
            source: 'flight-route',
            paint: {
              'line-color': '#D95D39',
              'line-width': 3.2,
              'line-dasharray': [2.2, 1.4],
            },
          });
        }

        const startTime = performance.now();
        const durationMs = 7500;
        const step = (now: number) => {
          if (disposed) return;
          const u = ((now - startTime) % durationMs) / durationMs;
          const floatIdx = u * (arcPoints.length - 1);
          const idx = Math.floor(floatIdx);
          const nextIdx = Math.min(arcPoints.length - 1, idx + 1);
          const frac = floatIdx - idx;

          const lng = arcPoints[idx][0] + (arcPoints[nextIdx][0] - arcPoints[idx][0]) * frac;
          const lat = arcPoints[idx][1] + (arcPoints[nextIdx][1] - arcPoints[idx][1]) * frac;
          const heading = calcBearing(arcPoints[idx], arcPoints[nextIdx]);

          planeMarker.setLngLat([lng, lat]);
          planeMarker.setRotation(heading);
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      markers.forEach((m) => m.remove());
      map?.remove();
      mapRef.current = null;
    };
  }, [trip.id, fromCoord[0], fromCoord[1], toCoord[0], toCoord[1], fromCode, toCode]);

  return (
    <div className="hero3d-card">
      <div ref={containerRef} className="hero3d-canvas globe-map-canvas" />

      <div className="hero3d-label">
        <span className="hero3d-sub">
          {leg?.airline ?? 'Flight'} · {distKm.toLocaleString()} km
        </span>
        <strong>
          {fromCode} ✈ {toCode}
        </strong>
      </div>

      <div className="hero3d-controls">
        <button
          id="btn-replay-flight"
          type="button"
          className={`h3d-pill-btn ${isReplaying ? 'active' : ''}`}
          onClick={replayFlight}
          title="Fly camera from Hong Kong to destination"
        >
          <Play size={12} />
          Fly
        </button>
      </div>
    </div>
  );
}
