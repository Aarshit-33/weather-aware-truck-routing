import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import type { Road } from '../api/types';
import { formatDuration, formatLocalTime, formatMiles } from '../lib/format';

/** Time, distance and arrival of a route. */
export function RoadSummary({ road, isRecommended }: { road: Road; isRecommended?: boolean }) {
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 24 }}>
        <Typography component="h3" variant="h2">
          {road.name}
        </Typography>
        {isRecommended && <Chip label="Recommended" color="primary" size="small" />}
        <Typography sx={{ ml: 'auto', fontSize: '1.125rem', fontWeight: 700 }}>
          {formatDuration(road.drive_seconds)}
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {formatMiles(road.miles)}
        {road.average_speed_mph !== null && `, ${Math.round(road.average_speed_mph)} mph average`}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Arrives {formatLocalTime(road.arrival)}
      </Typography>
      {road.has_ferry && (
        <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 700 }}>
          Includes a ferry. Check its schedule, as waiting time is not included.
        </Typography>
      )}
    </>
  );
}
