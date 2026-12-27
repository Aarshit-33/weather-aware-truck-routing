import { createTheme } from '@mui/material/styles';

/** The panels need this much room next to each other. Smaller screens stack them. */
export const WIDE_SCREEN_PX = 1280;

/** Calm, neutral colors, so that the risk colors stand out. */
export const theme = createTheme({
  palette: {
    primary: { main: '#0b4f5c' },
    background: { default: '#f3f6f7', paper: '#ffffff' },
    text: { primary: '#10242a', secondary: '#4a5d64' },
    divider: '#d5dee1',
  },
  shape: { borderRadius: 8 },
  breakpoints: { values: { xs: 0, sm: 600, md: WIDE_SCREEN_PX, lg: 1400, xl: 1800 } },
  typography: {
    // Based on the lettering of US highway signs.
    fontFamily: '"Overpass Variable", "Segoe UI", sans-serif',
    h1: { fontSize: '1.25rem', fontWeight: 700 },
    h2: { fontSize: '1rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 700 },
  },
});
