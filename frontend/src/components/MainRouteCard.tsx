import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { Road } from '../api/types';
import { formatDuration, formatLocalTime, formatMiles } from '../lib/format';

/** The first route found, shown while (or if) there is no comparison yet. */
export function MainRouteCard({ road }: { road: Road }) {
  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
        <Typography variant="h2">{road.name}</Typography>
        <Typography sx={{ fontSize: '1.125rem', fontWeight: 700 }}>
          {formatDuration(road.drive_seconds)}
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {formatMiles(road.miles)}, arrives {formatLocalTime(road.arrival)}
      </Typography>
      <Typography variant="body2" sx={{ mt: 1, fontWeight: 700 }}>
        {road.has_ferry && 'Includes a ferry. '}Weather not checked yet.
      </Typography>
    </Card>
  );
}
