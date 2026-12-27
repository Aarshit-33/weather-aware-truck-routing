import { Marker } from 'react-map-gl/maplibre';
import type { Route } from '../api/types';
import { useSmoothNumber } from '../hooks/useSmoothNumber';
import { pointAtSecond } from '../lib/routeLine';

interface Props {
  routes: Route[];
  selected: Route | null;
  hour: number;
}

/** Where the truck would be on each route at the chosen hour. */
export function TruckMarkers({ routes, selected, hour }: Props) {
  const seconds = useSmoothNumber(hour) * 3600;
  // The selected truck comes last, so it is on top where routes share a road.
  const ordered = [...routes].sort((a, b) => Number(a === selected) - Number(b === selected));

  return ordered.map((route) => {
    const [longitude, latitude] = pointAtSecond(route.line, seconds);
    const isSelected = route === selected;
    return (
      <Marker
        key={route.name}
        longitude={longitude}
        latitude={latitude}
        style={{ pointerEvents: 'none', zIndex: isSelected ? 2 : 1 }}
      >
        <div
          data-truck={route.name}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 8px',
            borderRadius: 14,
            border: '2px solid #fff',
            background: isSelected ? '#0b4f5c' : '#5c6d75',
            color: '#fff',
            font: '700 13px/1.4 "Overpass Variable", sans-serif',
          }}
        >
          <svg width="20" height="14" viewBox="0 0 20 14" fill="currentColor" aria-hidden>
            <path d="M0 1h12v9H0zM13 4h4l3 3v3h-7z" />
            <circle cx="4" cy="11.5" r="2" />
            <circle cx="15.5" cy="11.5" r="2" />
          </svg>
          {route.name.replace('Route ', '')}
        </div>
      </Marker>
    );
  });
}
