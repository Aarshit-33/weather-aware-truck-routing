import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { Road } from '../api/types';
import { RoadSummary } from './RoadSummary';

/** The first route found, shown while (or if) there is no comparison yet. */
export function MainRouteCard({ road }: { road: Road }) {
  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <RoadSummary road={road} />
      <Typography variant="body2" sx={{ mt: 1, fontWeight: 700 }}>
        Weather not checked yet
      </Typography>
    </Card>
  );
}
