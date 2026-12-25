import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ExternalLink, MapPin } from 'lucide-react';
import { getCleanVectorStyle } from '../lib/mapStyle';
import type { ItineraryDay, ItineraryStop } from '../types/travel';

interface DayMap3DProps {
  day: ItineraryDay;
  selectedStopId: string | null;
  onSelectStop: (stop: ItineraryStop) => void;
}

export function DayMap3D({ day, selectedStopId, onSelectStop }: DayMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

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

    let disposed = false;
    let map: maplibregl.Map | null = null;
    const markers: maplibregl.Marker[] = [];

    maplibregl.setWorkerUrl('/assets/maplibre-gl-worker.mjs');

    (async () => {
      const style = await getCleanVectorStyle(false);
      if (disposed || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [pts[0].lng, pts[0].lat],
        zoom: 13.5,
        pitch: 48,
        bearing: -15,
        attributionControl: false,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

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
          .addTo(map!);
        markers.push(marker);
      });

      map.on('load', () => {
        if (!map || disposed) return;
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
    })();

    return () => {
      disposed = true;
      markers.forEach((m) => m.remove());
      map?.remove();
      mapRef.current = null;
    };
  }, [day]);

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
