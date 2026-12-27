import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { TripRequest } from '../api/types';
import { formatClock, formatPounds } from '../lib/format';

/** The form in two lines, to leave room for the map on small screens. */
export function TripSummary({ request, onEdit }: { request: TripRequest; onEdit: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: '8px 8px 8px 16px' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 700 }}>
          {request.origin.name} to {request.destination.name}
        </Typography>
        <Typography noWrap variant="body2" color="text.secondary">
          {formatClock(request.departure)}, {formatPounds(request.load_lb)}
        </Typography>
      </Box>
      <Button variant="outlined" onClick={onEdit} sx={{ minHeight: 44 }}>
        Edit
      </Button>
    </Box>
  );
}
