import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Slider from '@mui/material/Slider';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import type { Heatmap, HeatLayerName, LocalTime } from '../api/types';
import { formatLocalTime, hoursLater } from '../lib/format';
import { RiskLegend } from './RiskLegend';

const HOURS_BETWEEN_MARKS = 12;
const LAYERS: [HeatLayerName, string][] = [
  ['overall', 'Risk'],
  ['wind', 'Wind'],
  ['rain', 'Rain'],
  ['snow', 'Snow'],
];

interface Props {
  departure: LocalTime;
  lastHour: number;
  hour: number;
  onHour: (hour: number) => void;
  layer: HeatLayerName;
  onLayer: (layer: HeatLayerName) => void;
  heatmap: Heatmap | null;
  /** Why the heatmap is missing or not complete. */
  heatmapProblem: string | null;
}

export function TimePanel(props: Props) {
  const { departure, lastHour, hour, onHour, layer, onLayer, heatmap, heatmapProblem } = props;
  const time = formatLocalTime(hoursLater(departure, hour));
  const marks = Array.from({ length: Math.floor(lastHour / HOURS_BETWEEN_MARKS) + 1 }, (_, i) => ({
    value: i * HOURS_BETWEEN_MARKS,
    label: `${i * HOURS_BETWEEN_MARKS}h`,
  }));
  const isLoading = !heatmapProblem && !heatmap?.weather.complete;

  return (
    <Paper
      square
      elevation={0}
      sx={{
        // On phones the map is too small to cover, so this goes below it.
        position: { md: 'absolute' },
        left: 16,
        right: 16,
        bottom: 36,
        borderRadius: { md: 1 },
        boxShadow: { md: 2 },
        px: 2.5,
        py: 1.5,
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
        <Typography component="p" sx={{ fontWeight: 700, mr: 'auto' }}>
          {hour === 0 ? 'Departure' : `${hour}h after departure`}
          <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            {time}
          </Typography>
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={layer}
          onChange={(_, value: HeatLayerName | null) => value && onLayer(value)}
          aria-label="Heatmap shows"
        >
          {LAYERS.map(([value, label]) => (
            <ToggleButton key={value} value={value} sx={{ px: 1.75, minHeight: 40 }}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
      <Box sx={{ px: 1.5 }}>
        <Slider
          value={hour}
          onChange={(_, value) => onHour(value as number)}
          min={0}
          max={lastHour}
          marks={marks}
          aria-label="Hours after departure"
          getAriaValueText={(value) => formatLocalTime(hoursLater(departure, value))}
        />
      </Box>
      {isLoading && (
        <Box role="status" sx={{ mb: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Loading the heatmap. This can take up to a minute.
          </Typography>
          <LinearProgress aria-hidden />
        </Box>
      )}
      {heatmapProblem && (
        <Typography role="status" variant="body2" color="error" sx={{ mb: 1 }}>
          {heatmapProblem}
        </Typography>
      )}
      <RiskLegend />
    </Paper>
  );
}
