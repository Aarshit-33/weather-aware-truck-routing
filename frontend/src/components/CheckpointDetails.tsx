import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Checkpoint, CountedLevel, RiskLevel } from '../api/types';
import { formatLocalTime, formatMiles } from '../lib/format';
import { RISK_COLORS, RISK_LABELS, RISK_TEXT_COLORS } from '../lib/risk';

/** Everything known about one checkpoint, shown in a popup on the map. */
export function CheckpointDetails({ checkpoint }: { checkpoint: Checkpoint }) {
  const { weather, risk, miles, eta, speed_mph } = checkpoint;

  return (
    <Box sx={{ p: 0.5, minWidth: 230, color: 'text.primary' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 3 }}>
        <Typography variant="h2" component="h3">
          {miles === 0 ? 'Start' : `Mile ${formatMiles(miles).replace(' mi', '')}`}
        </Typography>
        <RiskTag risk={risk} />
      </Box>
      <Typography variant="body2" sx={{ mt: 0.5 }}>
        ETA {formatLocalTime(eta)}
      </Typography>
      {weather ? (
        <>
          <Box
            component="dl"
            sx={{
              my: 1,
              display: 'grid',
              gridTemplateColumns: 'auto auto 1fr',
              gap: '4px 12px',
              typography: 'body2',
              '& dt': { color: 'text.secondary' },
              '& dd': { m: 0 },
            }}
          >
            <Reading name="Wind" value={weather.wind.mph} unit="mph" risk={weather.wind.risk} />
            <Reading
              name="Rain"
              value={weather.rain.in_per_hr}
              unit="in/hr"
              risk={weather.rain.risk}
            />
            <Reading
              name="Snow"
              value={weather.snow.in_per_hr}
              unit="in/hr"
              risk={weather.snow.risk}
            />
          </Box>
          {weather.multiple_hazards && (
            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
              Multiple hazards: {weather.hazards.join(' + ')}
            </Typography>
          )}
          <Typography variant="body2" color="text.secondary">
            {weather.gusts_mph !== null && `Gusts up to ${Math.round(weather.gusts_mph)} mph. `}
            {speed_mph !== null && `Driving about ${Math.round(speed_mph)} mph.`}
          </Typography>
        </>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          The weather here is still loading.
        </Typography>
      )}
    </Box>
  );
}

interface ReadingProps {
  name: string;
  value: number | null;
  unit: string;
  risk: CountedLevel;
}

function Reading({ name, value, unit, risk }: ReadingProps) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{value === null ? 'No data' : `${value} ${unit}`}</dd>
      <dd>{RISK_LABELS[risk]}</dd>
    </>
  );
}

function RiskTag({ risk }: { risk: RiskLevel }) {
  return (
    <Box
      component="span"
      sx={{
        px: 1,
        py: 0.25,
        borderRadius: 1,
        fontSize: '0.8125rem',
        fontWeight: 700,
        bgcolor: RISK_COLORS[risk],
        color: RISK_TEXT_COLORS[risk],
      }}
    >
      {RISK_LABELS[risk]}
    </Box>
  );
}
