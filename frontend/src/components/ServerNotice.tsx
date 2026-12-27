import Alert from '@mui/material/Alert';
import { useServerStatus } from '../hooks/useServerStatus';

/** Explains a slow start. Shows nothing when the server answers right away. */
export function ServerNotice() {
  const status = useServerStatus();

  if (status === 'waking') {
    return (
      <Alert severity="info" square>
        The server is waking up, which can take a minute. You can already fill in the form.
      </Alert>
    );
  }
  if (status === 'unreachable') {
    return (
      <Alert severity="error" square>
        The server is not answering. Reload the page to try again.
      </Alert>
    );
  }
  return null;
}
