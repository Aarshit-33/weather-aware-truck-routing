import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useRef, useState, type SubmitEvent } from 'react';
import type { TripRequest } from '../api/types';
import {
  departureLimits,
  FORM_FIELDS,
  INTERVALS_MILES,
  isLoadText,
  toRequest,
  validateForm,
  type FormField,
  type TripForm as Form,
} from '../lib/tripForm';
import { PlaceInput } from './PlaceInput';

interface Props {
  onSubmit: (request: TripRequest) => void;
  isLoading: boolean;
  /** Errors that only Django can find, such as a departure that has just passed. */
  serverErrors: Record<string, string>;
  /** One line over the map, instead of fields below each other. */
  isBar: boolean;
}

export function TripForm({ onSubmit, isLoading, serverErrors, isBar }: Props) {
  const [form, setForm] = useState<Form>(emptyForm);
  // Errors show up while typing, but not in fields that the user hasn't reached yet.
  const [touched, setTouched] = useState<ReadonlySet<FormField>>(new Set());
  const [hasTypedLetters, setHasTypedLetters] = useState(false);
  // A server error is about the values that were sent, so it goes away after an edit.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState<ReadonlySet<string>>(new Set());
  const inputs = useRef<Partial<Record<FormField, HTMLInputElement | null>>>({});
  // oxlint-disable-next-line react/purity -- Whether a departure has passed depends on the time.
  const now = new Date();
  const errors = validateForm(form, now);
  const departureRange = departureLimits(form.origin, now);

  function change(field: FormField | 'interval', update: Partial<Form>) {
    setForm((previous) => ({ ...previous, ...update }));
    setEditedSinceSubmit((previous) => new Set(previous).add(field));
    if (field !== 'interval') touch(field);
  }

  function touch(field: FormField) {
    setTouched((previous) => new Set(previous).add(field));
  }

  function untouch(field: FormField) {
    setTouched((previous) => new Set([...previous].filter((each) => each !== field)));
  }

  /** Letters and signs never get into the field. A message says why nothing happened. */
  function changeLoad(text: string) {
    const load = text.trim();
    setHasTypedLetters(!isLoadText(load));
    if (isLoadText(load)) change('load_lb', { load });
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const found = validateForm(form, new Date());
    setTouched(new Set(FORM_FIELDS));
    setEditedSinceSubmit(new Set());
    const first = FORM_FIELDS.find((field) => found[field]);
    if (first) inputs.current[first]?.focus();
    else onSubmit(toRequest(form));
  }

  function errorOf(field: FormField): string | undefined {
    if (field === 'load_lb' && hasTypedLetters) return 'Only digits are allowed.';
    const serverError = editedSinceSubmit.has(field) ? undefined : serverErrors[field];
    return (touched.has(field) ? errors[field] : undefined) ?? serverError;
  }

  /** The bar has no room for hints, so there the labels say more. */
  const hint = (text: string) => (isBar ? undefined : text);
  const variant = isBar ? 'filled' : 'outlined';

  function refOf(field: FormField) {
    return (input: HTMLInputElement | null) => {
      inputs.current[field] = input;
    };
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={submit}
      aria-label="Trip details"
      sx={
        isBar
          ? {
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 208px 124px 108px auto',
              '& > * + .MuiFormControl-root, & > * + .MuiAutocomplete-root': {
                borderLeft: 1,
                borderColor: 'divider',
              },
              '& .MuiFilledInput-root': { bgcolor: 'transparent', borderRadius: 0 },
              '& .MuiFilledInput-root::before': { borderBottomColor: 'transparent' },
              '& .MuiFilledInput-input': { fontWeight: 700, fontSize: '0.9375rem' },
              '& .MuiFormHelperText-root': { mb: 0.75 },
              // Line up with the text, not with the label above it.
              '& .MuiInputAdornment-root': { mt: '16px' },
              // MUI keeps room for two buttons here, but there is only one.
              '&& .MuiAutocomplete-inputRoot': { pr: '32px' },
            }
          : { display: 'grid', gap: 2 }
      }
    >
      <PlaceInput
        label="Origin"
        value={form.origin}
        onChange={(origin) => change('origin', { origin })}
        onTyping={() => untouch('origin')}
        onLeave={() => touch('origin')}
        error={errorOf('origin')}
        hint={hint('City or address in the US or Canada')}
        variant={variant}
        inputRef={refOf('origin')}
      />
      <PlaceInput
        label="Destination"
        value={form.destination}
        onChange={(destination) => change('destination', { destination })}
        onTyping={() => untouch('destination')}
        onLeave={() => touch('destination')}
        error={errorOf('destination')}
        hint={hint('City or address in the US or Canada')}
        variant={variant}
        inputRef={refOf('destination')}
      />
      <TextField
        label={isBar ? 'Departure, time at origin' : 'Departure'}
        type="datetime-local"
        value={form.departure}
        onChange={(event) => change('departure', { departure: event.target.value })}
        onBlur={() => touch('departure')}
        error={Boolean(errorOf('departure'))}
        helperText={errorOf('departure') ?? hint('Local time at the origin')}
        variant={variant}
        inputRef={refOf('departure')}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: departureRange }}
      />
      <TextField
        label={isBar ? 'Load, cargo only' : 'Load weight'}
        value={form.load}
        onChange={(event) => changeLoad(event.target.value)}
        onBlur={() => {
          setHasTypedLetters(false);
          touch('load_lb');
        }}
        error={Boolean(errorOf('load_lb'))}
        helperText={errorOf('load_lb') ?? hint('Cargo only, without the truck and trailer')}
        variant={variant}
        inputRef={refOf('load_lb')}
        slotProps={{
          inputLabel: { shrink: isBar || undefined },
          htmlInput: { inputMode: 'numeric', autoComplete: 'off' },
          input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
        }}
      />
      {isBar ? (
        <TextField
          select
          label="Check every"
          variant={variant}
          value={form.interval}
          onChange={(event) => change('interval', { interval: Number(event.target.value) })}
        >
          {INTERVALS_MILES.map((miles) => (
            <MenuItem key={miles} value={miles}>
              {miles} miles
            </MenuItem>
          ))}
        </TextField>
      ) : (
        <FormControl>
          <FormLabel id="interval-label" sx={{ mb: 1, fontSize: '0.875rem' }}>
            Check the weather every
          </FormLabel>
          <ToggleButtonGroup
            exclusive
            fullWidth
            color="primary"
            value={form.interval}
            onChange={(_, interval: number | null) => interval && change('interval', { interval })}
            aria-labelledby="interval-label"
          >
            {INTERVALS_MILES.map((miles) => (
              <ToggleButton key={miles} value={miles}>
                {miles} miles
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </FormControl>
      )}
      <Button
        type="submit"
        variant="contained"
        size="large"
        disabled={isLoading}
        sx={{ m: isBar ? '6px' : 0, height: 44, alignSelf: 'start', whiteSpace: 'nowrap' }}
      >
        {isLoading ? 'Finding routes...' : isBar ? 'Find route' : 'Find the safest route'}
      </Button>
    </Box>
  );
}

function emptyForm(): Form {
  return { origin: null, destination: null, departure: tomorrowMorning(), load: '', interval: 25 };
}

/** Tomorrow at 8 AM, in the format of the date field. */
function tomorrowMorning(): string {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T08:00`;
}
