import type * as maplibregl from 'maplibre-gl';

const LIBERTY_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

let cachedBaseStyle: maplibregl.StyleSpecification | null = null;
let inflightPromise: Promise<maplibregl.StyleSpecification> | null = null;

async function fetchBaseStyle(): Promise<maplibregl.StyleSpecification> {
  if (cachedBaseStyle) return cachedBaseStyle;
  if (!inflightPromise) {
    inflightPromise = fetch(LIBERTY_STYLE_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Style fetch failed: ${res.status}`);
        return res.json() as Promise<maplibregl.StyleSpecification>;
      })
      .then((json) => {
        cachedBaseStyle = json;
        return json;
      });
  }
  return inflightPromise;
}

/**
 * Returns a clean OpenFreeMap Liberty style with:
 * - Zero Simplified Chinese (`name:nonlatin` stripped, clean English `name_en` / `name:latin`)
 * - Warm editorial harmonizing tones for beenThere
 * - Optional 3D globe projection + sky atmosphere
 */
export async function getCleanVectorStyle(asGlobe: boolean): Promise<maplibregl.StyleSpecification> {
  const base = await fetchBaseStyle();
  const cloned = structuredClone(base);

  if (asGlobe) {
    cloned.projection = { type: 'globe' };
    cloned.sky = {
      'sky-color': '#14213D',
      'horizon-color': '#2B5B84',
      'fog-color': '#1B365D',
      'atmosphere-blend': 0.85,
    };
  }

  for (const layer of cloned.layers) {
    // Strip name:nonlatin (which renders Simplified Chinese in Asia) from all text labels
    if (layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout) {
      const tf = layer.layout['text-field'];
      const serialized = JSON.stringify(tf);
      if (serialized.includes('name:nonlatin') || serialized.includes('name:latin') || serialized.includes('name_en')) {
        layer.layout['text-field'] = [
          'coalesce',
          ['get', 'name_en'],
          ['get', 'name:latin'],
          ['get', 'name'],
        ];
      }
    }

    // Subtle editorial ocean & land harmonization
    if (layer.id === 'background' && layer.type === 'background') {
      layer.paint = {
        ...layer.paint,
        'background-color': asGlobe ? '#EFEAE0' : '#F4EFE6',
      };
    }
    if (layer.id === 'water' && layer.type === 'fill') {
      layer.paint = {
        ...layer.paint,
        'fill-color': asGlobe ? '#8BB8D0' : '#B8D4E3',
      };
    }
  }

  return cloned;
}
