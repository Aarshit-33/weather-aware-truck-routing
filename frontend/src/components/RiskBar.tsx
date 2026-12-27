import Box from '@mui/material/Box';
import type { Route } from '../api/types';
import { formatMiles } from '../lib/format';
import { COUNTED_LEVELS, RISK_COLORS, RISK_LABELS } from '../lib/risk';

/** How the miles of a route are divided over the risk levels. */
export function RiskBar({ route }: { route: Route }) {
  const levels = COUNTED_LEVELS.filter((level) => route.miles_by_level[level] > 0);
  const inWords = levels.map(
    (level) => `${RISK_LABELS[level]} ${formatMiles(route.miles_by_level[level])}`,
  );

  return (
    <Box
      role="img"
      aria-label={`${route.name}: ${inWords.join(', ')}`}
      sx={{ display: 'flex', gap: '2px', height: 14, borderRadius: 1, overflow: 'hidden' }}
    >
      {levels.map((level, index) => (
        <Box
          key={level}
          title={inWords[index]}
          sx={{ flex: route.miles_by_level[level], minWidth: 4, bgcolor: RISK_COLORS[level] }}
        />
      ))}
    </Box>
  );
}

export function RiskDot({ color }: { color: string }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color, flexShrink: 0 }}
    />
  );
}
