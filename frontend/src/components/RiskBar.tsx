import Box from '@mui/material/Box';
import type { Route } from '../api/types';
import { formatMiles } from '../lib/format';
import { COUNTED_LEVELS, RISK_COLORS, RISK_LABELS } from '../lib/risk';

/** Miles at each risk level, as a bar and in words. */
export function RiskBar({ milesByLevel }: { milesByLevel: Route['miles_by_level'] }) {
  const levels = COUNTED_LEVELS.filter((level) => milesByLevel[level] > 0);

  return (
    <Box>
      <Box
        aria-hidden
        sx={{ display: 'flex', gap: '2px', height: 10, borderRadius: 1, overflow: 'hidden' }}
      >
        {levels.map((level) => (
          <Box
            key={level}
            sx={{ flex: milesByLevel[level], minWidth: 4, bgcolor: RISK_COLORS[level] }}
          />
        ))}
      </Box>
      <Box
        component="ul"
        sx={{ m: 0, mt: 1, p: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}
      >
        {levels.map((level) => (
          <Box
            component="li"
            key={level}
            sx={{ display: 'flex', alignItems: 'center', gap: 0.75, typography: 'body2' }}
          >
            <RiskDot color={RISK_COLORS[level]} />
            {RISK_LABELS[level]} {formatMiles(milesByLevel[level])}
          </Box>
        ))}
      </Box>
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
