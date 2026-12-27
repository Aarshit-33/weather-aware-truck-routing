import Box from '@mui/material/Box';
import { useState } from 'react';
import type { HeatLayerName, Route } from '../api/types';
import type { TripState } from '../hooks/useTrip';
import { HeatLayer } from './HeatLayer';
import { RouteMap } from './RouteMap';
import { TimePanel } from './TimePanel';
import { TruckMarkers } from './TruckMarkers';

interface Props extends Pick<
  TripState,
  'request' | 'mainRoute' | 'trip' | 'heatmap' | 'heatmapProblem'
> {
  selected: Route | null;
  onSelect: (routeName: string) => void;
}

/** The map and its time slider. The hour lives here, so that sliding redraws only the map. */
export function MapSection(props: Props) {
  const { request, mainRoute, trip, heatmap, heatmapProblem, selected, onSelect } = props;
  // Remembers its search, so that a new one starts again at the departure.
  const [picked, setPicked] = useState({ request, hour: 0 });
  const hour = picked.request === request ? picked.hour : 0;
  const [layer, setLayer] = useState<HeatLayerName>('overall');

  return (
    <Box
      component="section"
      aria-label="Map"
      sx={{
        gridArea: 'map',
        position: 'relative',
        // The form is taller before the first search, because it has a title then.
        '--map-buttons-top': { xs: '92px', md: request ? '92px' : '160px' },
        // On small screens there is only the form until the first search.
        display: { xs: request ? 'flex' : 'none', md: 'flex' },
        flexDirection: 'column',
      }}
    >
      <Box sx={{ height: { xs: '50dvh', md: 'auto' }, flex: { md: 1 }, minHeight: 0 }}>
        <RouteMap
          request={request}
          mainRoute={mainRoute}
          trip={trip}
          selected={selected}
          onSelect={onSelect}
        >
          {heatmap && <HeatLayer heatmap={heatmap} layer={layer} hour={hour} />}
          {trip && <TruckMarkers routes={trip.routes} selected={selected} hour={hour} />}
        </RouteMap>
      </Box>
      {trip && (
        <TimePanel
          departure={trip.routes[0].checkpoints[0].eta}
          lastHour={trip.slider_hours}
          hour={hour}
          onHour={(newHour) => setPicked({ request, hour: newHour })}
          layer={layer}
          onLayer={setLayer}
          heatmap={heatmap}
          heatmapProblem={heatmapProblem}
        />
      )}
    </Box>
  );
}
