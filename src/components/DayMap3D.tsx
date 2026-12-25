import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ExternalLink, Globe, Layers, MapPin } from 'lucide-react';
import type { ItineraryDay, ItineraryStop } from '../types/travel';

interface DayMap3DProps {
  day: ItineraryDay;
  selectedStopId: string | null;
  onSelectStop: (stop: ItineraryStop) => void;
}

type DayMapMode = 'vector3d' | 'satellite';

function buildSatelliteStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      esriSat: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution: 'Esri Satellite',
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
      { id: 'sat', type: 'raster', source: 'esriSat' },
      { id: 'labels', type: 'raster', source: 'esriLabels' },
    ],
  };
}

export function DayMap3D({ day, selectedStopId, onSelectStop }: DayMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mode, setMode] = useState<DayMapMode>('vector3d');

  const localStops = day.stops.filter((s) => !(s.category === 'flight' && s.name.includes('HKG')));
  const pts = localStops.length > 0 ? localStops : day.stops;
  const firstStop = pts[0];

  const googleMapsUrl = firstStop
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${firstStop.name} ${firstStop.area}`,
      )}`
    : 'https://www.google.com/maps';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || pts.length === 0) return;

    maplibregl.setWorkerUrl('/assets/maplibre-gl-worker.mjs');

    const map = new maplibregl.Map({
      container: el,
      style:
        mode === 'vector3d'
          ? 'https://tiles.openfreemap.org/styles/liberty'
          : buildSatelliteStyle(),
      center: [pts[0].lng, pts[0].lat],
      zoom: 13.5,
      pitch: 48,
      bearing: -15,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

    const markers: maplibregl.Marker[] = [];

    pts.forEach((stop, idx) => {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'atlas-map-pin';
      pin.style.setProperty('--pin-color', day.color);
      pin.textContent = String(idx + 1);
      pin.title = stop.name;
      pin.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectStop(stop);
      });

      const popupHtml = `
        <div class="gmap-popup">
          <strong>${stop.name}</strong>
          <span>${stop.time}</span>
          <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${stop.name} ${stop.area}`,
          )}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
        </div>
      `;

      const marker = new maplibregl.Marker({ element: pin })
        .setLngLat([stop.lng, stop.lat])
        .setPopup(new maplibregl.Popup({ offset: 16 }).setHTML(popupHtml))
        .addTo(map);
      markers.push(marker);
    });

    map.on('load', () => {
      if (pts.length > 1 && !map.getSource('day-route')) {
        map.addSource('day-route', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: pts.map((s) => [s.lng, s.lat]),
            },
          },
        });
        map.addLayer({
          id: 'day-route-line',
          type: 'line',
          source: 'day-route',
          paint: {
            'line-color': day.color,
            'line-width': 4,
            'line-opacity': 0.85,
          },
        });
      }

      if (pts.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        pts.forEach((s) => bounds.extend([s.lng, s.lat]));
        map.fitBounds(bounds, {
          padding: 46,
          maxZoom: 15,
          pitch: 46,
          bearing: -12,
          duration: 0,
        });
      }
    });

    return () => {
      markers.forEach((m) => m.remove());
      map.remove();
      mapRef.current = null;
    };
  }, [day, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedStopId) return;
    const stop = pts.find((s) => s.id === selectedStopId);
    if (!stop) return;
    map.flyTo({
      center: [stop.lng, stop.lat],
      zoom: 15.2,
      pitch: 56,
      bearing: -18,
      duration: 850,
    });
  }, [selectedStopId]);

  return (
    <section className="clean-card map-box-card">
      <div className="clean-card-head">
        <h2>
          <MapPin size={15} /> 3D Map
        </h2>
        <div className="map-head-actions">
          <button
            type="button"
            className="mini-action-btn"
            onClick={() => setMode((m) => (m === 'vector3d' ? 'satellite' : 'vector3d'))}
          >
            {mode === 'vector3d' ? <Globe size={13} /> : <Layers size={13} />}
            {mode === 'vector3d' ? 'Satellite' : '3D City'}
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mini-action-btn gmap-link-btn"
          >
            Google Maps
            <ExternalLink size={12} />
          </a>
        </div>
      </div>
      <div ref={containerRef} className="day-leaflet-map" />
    </section>
  );
}
