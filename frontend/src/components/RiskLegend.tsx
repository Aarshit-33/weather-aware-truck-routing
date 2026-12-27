import Box from '@mui/material/Box';
import { COUNTED_LEVELS, RISK_COLORS, RISK_LABELS, RISK_SIGNS } from '../lib/risk';
import { RiskDot } from './RiskBar';

export function RiskLegend() {
  return (
    <Box
      component="ul"
      aria-label="Risk levels"
      sx={{
        m: 0,
        p: 0,
        listStyle: 'none',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '4px 14px',
      }}
    >
      {COUNTED_LEVELS.map((level) => (
        <Box
          component="li"
          key={level}
          sx={{ display: 'flex', alignItems: 'center', gap: 0.75, typography: 'body2' }}
        >
          <RiskDot color={RISK_COLORS[level]} />
          {level === 'unknown' ? 'Unknown or loading' : RISK_LABELS[level]}
          {RISK_SIGNS[level] && <b aria-hidden>{RISK_SIGNS[level]}</b>}
        </Box>
      ))}
    </Box>
  );
}
