import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { Road, Trip } from '../api/types';
import { MainRouteCard } from './MainRouteCard';

export function LoadingRoutes({ mainRoute }: { mainRoute: Road | null }) {
  return (
    <Box role="status" sx={{ display: 'grid', gap: 1.5 }}>
      <Typography variant="body2">
        {mainRoute
          ? 'Route found. Looking for alternatives and checking the weather.'
          : 'Finding a truck route. Very long trips can take up to 35 seconds.'}
      </Typography>
      <LinearProgress aria-hidden />
      {mainRoute && <MainRouteCard road={mainRoute} />}
      {(mainRoute ? ['B', 'C'] : ['A', 'B', 'C']).map((name) => (
        <Skeleton key={name} variant="rounded" height={148} />
      ))}
    </Box>
  );
}

/** What the driver should do, and how sure we are of it. */
export function TripAdvice({ trip, notice }: { trip: Trip; notice: string | null }) {
  const { weather, recommendation, warnings } = trip;
  const isWaiting = !weather.complete && weather.loaded_places === 0;

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {!weather.complete && (
        <Box role="status">
          <Typography variant="body2" sx={{ mb: 0.75 }}>
            {isWaiting
              ? 'The weather service is busy. Trying again shortly.'
              : `Early result. Loading detailed weather: ${weather.loaded_places} of ${weather.total_places} places.`}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={(100 * weather.loaded_places) / weather.total_places}
            aria-label="Weather loaded"
          />
        </Box>
      )}
      {!isWaiting && (
        <Alert severity={recommendation.route ? 'success' : 'error'} variant="outlined">
          <AlertTitle>
            {recommendation.route ? `Take ${recommendation.route}` : 'No route recommended'}
          </AlertTitle>
          {recommendation.reason}
        </Alert>
      )}
      {[...warnings, ...(notice ? [notice] : [])].map((message) => (
        <Alert key={message} severity="warning" variant="outlined">
          {message}
        </Alert>
      ))}
    </Box>
  );
}
