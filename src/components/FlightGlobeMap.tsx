import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Globe, Layers, Play } from 'lucide-react';
import type { Trip } from '../types/travel';

interface FlightGlobeMapProps {
  trip: Trip;
}

type GlobeTheme = 'satellite' | 'vector';

function buildSatelliteGlobeStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: {
      'atmosphere-blend': 0.85,
    },
    sources: {
      esriSat: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution: 'Esri, Maxar, Earthstar Geographics',
      },
      esriLabels: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#0b1628' },
      },
      {
        id: 'esri-sat-layer',
        type: 'raster',
        source: 'esriSat',
      },
      {
        id: 'esri-labels-layer',
        type: 'raster',
        source: 'esriLabels',
        paint: { 'raster-opacity': 0.9 },
      },
    ],
  };
}

/**
 * Generates smooth spherical great-circle interpolation points between two [lng, lat] coordinates
 */
function greatCircleCoords(
  from: [number, number],
  to: [number, number],
  steps = 90,
): [number, number][] {
  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;
  const lat1 = from[1] * toRad;
  const lon1 = from[0] * toRad;
  const lat2 = to[1] * toRad;
  const lon2 = to[0] * toRad;

  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((lat1 - lat2) / 2) ** 2 +
          Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon1 - lon2) / 2) ** 2,
      ),
    );

  if (d < 1e-6) return [from, to];

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * toDeg;
    const lon = Math.atan2(y, x) * toDeg;
    coords.push([lon, lat]);
  }
  return coords;
}

function calcBearing(a: [number, number], b: [number, number]): number {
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
  const [theme, setTheme] = useState<GlobeTheme>('satellite');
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

    const mid: [number, number] = [(fromCoord[0] + toCoord[0]) / 2, (fromCoord[1] + toCoord[1]) / 2];
    const span = Math.hypot(toCoord[0] - fromCoord[0], toCoord[1] - fromCoord[1]);
    const initialZoom = span > 45 ? 1.85 : span > 25 ? 2.55 : 3.25;

    maplibregl.setWorkerUrl('/assets/maplibre-gl-worker.mjs');

    const map = new maplibregl.Map({
      container: el,
      style:
        theme === 'satellite'
          ? buildSatelliteGlobeStyle()
          : 'https://tiles.openfreemap.org/styles/liberty',
      center: mid,
      zoom: initialZoom,
      pitch: 18,
      attributionControl: false,
    });
    mapRef.current = map;

    const arcPoints = greatCircleCoords(fromCoord, toCoord, 100);
    let raf = 0;

    // Animated SVG Airplane DOM Marker
    const planeEl = document.createElement('div');
    planeEl.className = 'flight-plane-marker';
    planeEl.innerHTML = `
      <svg viewBox="0 0 24 24" width="28" height="28" fill="#FFFFFF" stroke="#14213D" stroke-width="1.2">
        <path d="M12 2L14.2 9.2L21 12.2L21 14.3L14.2 12.6L14.2 18.2L17 20L17 21.5L12 20.2L7 21.5L7 20L9.8 18.2L9.8 12.6L3 14.3L3 12.2L9.8 9.2L12 2Z"/>
      </svg>
    `;
    const planeMarker = new maplibregl.Marker({ element: planeEl, rotationAlignment: 'map' })
      .setLngLat(arcPoints[0])
      .addTo(map);

    // Airport Pill Markers
    const makeAirportEl = (code: string, isDest: boolean) => {
      const d = document.createElement('div');
      d.className = `airport-globe-tag ${isDest ? 'is-dest' : ''}`;
      d.textContent = code;
      return d;
    };

    const fromMarker = new maplibregl.Marker({ element: makeAirportEl(fromCode, false) })
      .setLngLat(fromCoord)
      .addTo(map);
    const toMarker = new maplibregl.Marker({ element: makeAirportEl(toCode, true) })
      .setLngLat(toCoord)
      .addTo(map);

    map.on('load', () => {
      if (theme === 'vector') {
        try {
          map.setProjection({ type: 'globe' });
        } catch {
          // fallback flat if unsupported
        }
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
            'line-opacity': 0.28,
            'line-blur': 4,
          },
        });

        map.addLayer({
          id: 'flight-route-line',
          type: 'line',
          source: 'flight-route',
          paint: {
            'line-color': '#D95D39',
            'line-width': 3,
            'line-dasharray': [2.2, 1.4],
          },
        });
      }

      const startTime = performance.now();
      const durationMs = 7500;
      const step = (now: number) => {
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

    return () => {
      cancelAnimationFrame(raf);
      planeMarker.remove();
      fromMarker.remove();
      toMarker.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [trip.id, theme, fromCoord[0], fromCoord[1], toCoord[0], toCoord[1], fromCode, toCode]);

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
        <button
          id="btn-toggle-globe-style"
          type="button"
          className="h3d-pill-btn"
          onClick={() => setTheme((t) => (t === 'satellite' ? 'vector' : 'satellite'))}
          title="Switch Satellite / 3D Vector map"
        >
          {theme === 'satellite' ? <Layers size={12} /> : <Globe size={12} />}
          {theme === 'satellite' ? '3D Map' : 'Satellite'}
        </button>
      </div>
    </div>
  );
}
