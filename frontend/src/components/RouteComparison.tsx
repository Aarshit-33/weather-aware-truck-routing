import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import type { Route, Trip } from '../api/types';
import { formatDuration, formatMiles, formatShortTime } from '../lib/format';
import { RiskBar } from './RiskBar';

interface Props {
  trip: Trip;
  selected: Route | null;
  onSelect: (routeName: string) => void;
}

/** All routes side by side, one column each. */
export function RouteComparison({ trip, selected, onSelect }: Props) {
  const { routes, recommendation } = trip;
  const withFerry = routes.filter((route) => route.has_ferry).map((route) => route.name);

  return (
    <Box>
      <Box
        component="table"
        sx={{
          width: '100%',
          tableLayout: 'fixed',
          borderCollapse: 'collapse',
          fontSize: '0.875rem',
          fontVariantNumeric: 'tabular-nums',
          '& th, & td': {
            p: '9px 6px',
            borderBottom: 1,
            borderColor: 'divider',
            textAlign: 'right',
          },
          '& tbody th': { pl: 0, textAlign: 'left', fontWeight: 400, color: 'text.secondary' },
          '& tbody tr:last-child > *': { borderBottom: 0 },
          '& .selected': { bgcolor: '#e3eef0', fontWeight: 700 },
          '& td': { cursor: 'pointer' },
        }}
      >
        <thead>
          <tr>
            <Box component="td" sx={{ width: '26%' }} />
            {routes.map(({ name }) => (
              <Box
                component="th"
                scope="col"
                key={name}
                className={name === selected?.name ? 'selected' : undefined}
                sx={{ '&&': { p: 0 }, verticalAlign: 'top' }}
              >
                <ButtonBase
                  onClick={() => onSelect(name)}
                  aria-pressed={name === selected?.name}
                  sx={{
                    width: '100%',
                    minHeight: 56,
                    p: '8px 6px',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    justifyContent: 'flex-start',
                    font: 'inherit',
                    borderTop: 3,
                    borderColor: name === selected?.name ? 'primary.main' : 'transparent',
                    '&.Mui-focusVisible': { outline: '2px solid', outlineOffset: -2 },
                  }}
                >
                  <Box component="span" sx={{ fontSize: '1rem', fontWeight: 700 }}>
                    {name}
                  </Box>
                  {name === recommendation.route && (
                    <Box
                      component="span"
                      sx={{ fontSize: '0.75rem', fontWeight: 700, color: 'primary.main' }}
                    >
                      Best route
                    </Box>
                  )}
                </ButtonBase>
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowsFor(routes).map(([label, show]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {routes.map((route) => (
                <td
                  key={route.name}
                  className={route === selected ? 'selected' : undefined}
                  // The button above does the same for keyboards and screen readers.
                  onClick={() => onSelect(route.name)}
                  style={{ whiteSpace: 'pre-line' }}
                >
                  {show(route)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>

      {withFerry.length > 0 && (
        <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 700 }}>
          {withFerry.length === routes.length
            ? 'Every route includes a ferry'
            : `With a ferry: ${withFerry.join(', ')}`}
          . Check the schedule, as waiting time is not included.
        </Typography>
      )}

      <Typography variant="h2" sx={{ mt: 2.5, mb: 1.25 }}>
        Miles at each risk level
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px 12px' }}>
        {routes.map((route) => (
          <Box key={route.name} sx={{ display: 'contents' }}>
            <Typography variant="body2" aria-hidden sx={{ fontWeight: 700, lineHeight: 1.1 }}>
              {route.name.replace('Route ', '')}
            </Typography>
            <RiskBar route={route} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}

type Row = [label: string, show: (route: Route) => string];

/** The miles add up to the distance. Danger comes first, as in the recommendation. */
function rowsFor(routes: Route[]): Row[] {
  const miles =
    (level: keyof Route['miles_by_level']) =>
    ({ miles_by_level }: Route) =>
      formatMiles(miles_by_level[level]);
  const rows: Row[] = [
    ['No Travel', miles('no_travel')],
    ['Severe', miles('severe')],
    ['High', miles('high')],
    ['Moderate', miles('moderate')],
    ['Low', miles('low')],
    ['Average risk', ({ average_risk }) => average_risk?.toFixed(1) ?? '-'],
    ['Time', ({ drive_seconds }) => formatDuration(drive_seconds)],
    ['Distance', (route) => formatMiles(route.miles)],
    ['Avg speed', ({ average_speed_mph: mph }) => (mph === null ? '-' : `${Math.round(mph)} mph`)],
    [`Arrives (${routes[0].arrival.zone})`, ({ arrival }) => formatShortTime(arrival)],
  ];
  // Missing weather is rare, but must not go unnoticed.
  if (routes.some((route) => route.miles_by_level.unknown > 0)) {
    rows.splice(5, 0, ['Unknown', miles('unknown')]);
  }
  return rows;
}
