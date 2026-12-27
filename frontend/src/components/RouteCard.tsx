import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Typography from '@mui/material/Typography';
import type { Route } from '../api/types';
import { RiskBar } from './RiskBar';
import { RoadSummary } from './RoadSummary';

interface Props {
  route: Route;
  isRecommended: boolean;
  isSelected: boolean;
  onSelect: () => void;
}

export function RouteCard({ route, isRecommended, isSelected, onSelect }: Props) {
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: isSelected ? 'primary.main' : 'divider',
        // A shadow instead of a thicker border, so that nothing moves when selecting.
        boxShadow: (theme) =>
          isSelected ? `0 0 0 1px ${theme.palette.primary.main}` : 'none',
      }}
    >
      <CardActionArea onClick={onSelect} aria-pressed={isSelected} sx={{ p: 2 }}>
        <RoadSummary road={route} isRecommended={isRecommended} />
        <Box sx={{ mt: 1.5 }}>
          <RiskBar milesByLevel={route.miles_by_level} />
        </Box>
        {route.average_risk !== null && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Average risk {route.average_risk.toFixed(1)} on a scale of 0 to 4
          </Typography>
        )}
      </CardActionArea>
    </Card>
  );
}
