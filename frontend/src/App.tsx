import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useState } from 'react';
import type { TripRequest } from './api/types';
import { MainRouteCard } from './components/MainRouteCard';
import { MapSection } from './components/MapSection';
import { RouteComparison } from './components/RouteComparison';
import { TripForm } from './components/TripForm';
import { ServerNotice } from './components/ServerNotice';
import { LoadingRoutes, TripAdvice } from './components/TripStatus';
import { TripSummary } from './components/TripSummary';
import { useTrip } from './hooks/useTrip';

const NO_ERRORS = {};

export default function App() {
  const { search, ...state } = useTrip();
  const { request, mainRoute, trip, heatmap, heatmapProblem, isLoading, error, notice } = state;
  const [picked, setPicked] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);
  const isWide = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'), { noSsr: true });

  // Until the user picks a route, show the best one, even if that changes.
  const shownName = picked ?? trip?.recommendation.ranking[0];
  const selected = trip?.routes.find((route) => route.name === shownName) ?? null;

  const fieldErrors = error?.fields ?? NO_ERRORS;
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const showsSummary = !isWide && request !== null && !isEditing && !hasFieldErrors;

  function start(newRequest: TripRequest) {
    setPicked(null);
    setIsEditing(false);
    search(newRequest);
    if (!isWide) scrollToTop();
  }

  function selectInTable(routeName: string) {
    setPicked(routeName);
    // On small screens, the map is above the table and would change out of sight.
    if (!isWide) scrollToTop();
  }

  return (
    <Box
      component="main"
      sx={{
        height: { md: '100dvh' },
        display: 'grid',
        // The map has all the room until there is something to show next to it.
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          md: request ? 'minmax(0, 1fr) 410px' : 'minmax(0, 1fr)',
        },
        gridTemplateRows: { md: '100dvh' },
        gridTemplateAreas: {
          xs: '"form" "map" "results"',
          md: request ? '"map results"' : '"map"',
        },
      }}
    >
      <Paper
        elevation={isWide || showsSummary ? 3 : 0}
        square={!isWide && !showsSummary}
        sx={{
          // Lies on top of the map, except when a small screen shows the whole form.
          gridArea: isWide || showsSummary ? 'map' : 'form',
          alignSelf: 'start',
          zIndex: 3,
          m: isWide ? 2 : showsSummary ? 1.5 : 0,
          minWidth: 0,
        }}
      >
        {showsSummary && <TripSummary request={request} onEdit={() => setIsEditing(true)} />}
        {/* Hidden instead of removed, so that it keeps what was entered. */}
        <Box sx={{ display: showsSummary ? 'none' : 'block', p: isWide ? 0 : 2.5 }}>
          {(!isWide || !request) && (
            <Box sx={{ p: isWide ? '14px 14px 6px' : 0, mb: isWide ? 0 : 2.5 }}>
              <Typography variant="h1">Weather-Aware Truck Routing</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Compare three truck routes by weather risk and travel time.
              </Typography>
            </Box>
          )}
          <TripForm
            onSubmit={start}
            isLoading={isLoading}
            serverErrors={fieldErrors}
            isBar={isWide}
          />
        </Box>
        <ServerNotice />
      </Paper>

      <MapSection
        request={request}
        mainRoute={mainRoute}
        trip={trip}
        heatmap={heatmap}
        heatmapProblem={heatmapProblem}
        selected={selected}
        onSelect={setPicked}
      />

      {request && (
        <Box
          component="section"
          aria-label="Routes"
          sx={{
            gridArea: 'results',
            overflowY: { md: 'auto' },
            p: 2.5,
            display: 'grid',
            gap: 2,
            alignContent: 'start',
            bgcolor: 'background.paper',
            borderLeft: { md: 1 },
            borderColor: { md: 'divider' },
          }}
        >
          {isWide && <Typography variant="h1">Weather-Aware Truck Routing</Typography>}
          {error && <Alert severity="error">{error.message}</Alert>}
          {error && mainRoute && <MainRouteCard road={mainRoute} />}
          {isLoading && <LoadingRoutes mainRoute={mainRoute} />}
          {trip && (
            <>
              <TripAdvice trip={trip} notice={notice} />
              <RouteComparison trip={trip} selected={selected} onSelect={selectInTable} />
              <Typography variant="body2" color="text.secondary">
                Select a route in the table or on the map to see its checkpoints.
              </Typography>
            </>
          )}
        </Box>
      )}
    </Box>
  );
}

function scrollToTop() {
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: isCalm ? 'instant' : 'smooth' });
}
