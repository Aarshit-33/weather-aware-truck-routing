import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { isStillLoading } from '../api/loadWithWeather';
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
      <Skeleton variant="rounded" height={96} />
      <Skeleton variant="rounded" height={300} />
    </Box>
  );
}

/** What the driver should do, and how sure we are of it. */
export function TripAdvice({ trip, notice }: { trip: Trip; notice: string | null }) {
  const { weather, recommendation, warnings } = trip;
  const isLoading = isStillLoading(weather);
  const isWaiting = isLoading && weather.loaded_places === 0;

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {isLoading && (
        <Box role="status">
          <Typography variant="body2" sx={{ mb: 0.75 }}>
            {isWaiting
              ? weather.next_load_in_seconds === 0
                ? 'Loading the weather. This can take up to a minute.'
                : 'The weather service is busy. Trying again shortly.'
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
        <Box
          role="status"
          sx={{
            p: 2.25,
            borderRadius: 1.5,
            color: '#fff',
            bgcolor: recommendation.route ? 'primary.main' : 'error.dark',
          }}
        >
          <Typography component="p" sx={{ fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.2 }}>
            {recommendation.route ? `Take ${recommendation.route}` : 'No route recommended'}
          </Typography>
          <Typography sx={{ mt: 0.5 }}>{recommendation.reason}</Typography>
        </Box>
      )}
      {[...warnings, ...(notice ? [notice] : [])].map((message) => (
        <Alert key={message} severity="warning" variant="outlined">
          {message}
        </Alert>
      ))}
    </Box>
  );
}
