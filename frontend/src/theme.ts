import { createTheme } from '@mui/material/styles';

/** Calm, neutral colors, so that the risk colors stand out. */
export const theme = createTheme({
  palette: {
    primary: { main: '#0b4f5c' },
    background: { default: '#f3f6f7', paper: '#ffffff' },
    text: { primary: '#10242a', secondary: '#4a5d64' },
    divider: '#d5dee1',
  },
  shape: { borderRadius: 8 },
  typography: {
    // Based on the lettering of US highway signs.
    fontFamily: '"Overpass Variable", "Segoe UI", sans-serif',
    h1: { fontSize: '1.25rem', fontWeight: 700 },
    h2: { fontSize: '1rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 700 },
  },
});
