import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import type { TripRequest } from './api/types';
import { MainRouteCard } from './components/MainRouteCard';
import { MapSection } from './components/MapSection';
import { RouteCard } from './components/RouteCard';
import { TripForm } from './components/TripForm';
import { LoadingRoutes, TripAdvice } from './components/TripStatus';
import { useTrip } from './hooks/useTrip';

const NO_ERRORS = {};

export default function App() {
  const { search, ...state } = useTrip();
  const { request, mainRoute, trip, heatmap, heatmapProblem, isLoading, error, notice } = state;
  const [picked, setPicked] = useState<string | null>(null);

  // Until the user picks a route, show the best one, even if that changes.
  const shownName = picked ?? trip?.recommendation.ranking[0];
  const selected = trip?.routes.find((route) => route.name === shownName) ?? null;

  function start(newRequest: TripRequest) {
    setPicked(null);
    search(newRequest);
  }

  return (
    <Box
      sx={{
        height: { md: '100dvh' },
        display: 'grid',
        gridTemplateColumns: { md: '400px 1fr' },
        gridTemplateRows: { xs: 'auto auto', md: '100dvh' },
        gridTemplateAreas: { xs: '"map" "panel"', md: '"panel map"' },
      }}
    >
      <Box
        component="main"
        sx={{
          gridArea: 'panel',
          overflowY: { md: 'auto' },
          p: 2.5,
          display: 'grid',
          gap: 2.5,
          alignContent: 'start',
          borderRight: { md: 1 },
          borderColor: { md: 'divider' },
        }}
      >
        <Typography variant="h1">Weather-Aware Truck Routing</Typography>
        <TripForm onSubmit={start} isLoading={isLoading} serverErrors={error?.fields ?? NO_ERRORS} />
        {error && <Alert severity="error">{error.message}</Alert>}
        {isLoading && <LoadingRoutes mainRoute={mainRoute} />}
        {error && mainRoute && <MainRouteCard road={mainRoute} />}
        {trip && (
          <Box component="section" aria-label="Routes" sx={{ display: 'grid', gap: 1.5 }}>
            <TripAdvice trip={trip} notice={notice} />
            {trip.recommendation.ranking.map((name) => {
              const route = trip.routes.find((each) => each.name === name);
              return (
                route && (
                  <RouteCard
                    key={name}
                    route={route}
                    isRecommended={name === trip.recommendation.route}
                    isSelected={name === selected?.name}
                    onSelect={() => setPicked(name)}
                  />
                )
              );
            })}
          </Box>
        )}
      </Box>
      <MapSection
        request={request}
        mainRoute={mainRoute}
        trip={trip}
        heatmap={heatmap}
        heatmapProblem={heatmapProblem}
        selected={selected}
        onSelect={setPicked}
      />
    </Box>
  );
}
