import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useRef, useState, type SubmitEvent } from 'react';
import type { TripRequest } from '../api/types';
import {
  INTERVALS_MILES,
  toRequest,
  validateForm,
  type FormErrors,
  type FormField,
  type TripForm as Form,
} from '../lib/tripForm';
import { PlaceInput } from './PlaceInput';

interface Props {
  onSubmit: (request: TripRequest) => void;
  isLoading: boolean;
  /** Errors that only Django can find, such as a departure that has just passed. */
  serverErrors: Record<string, string>;
}

export function TripForm({ onSubmit, isLoading, serverErrors }: Props) {
  const [form, setForm] = useState<Form>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  // A server error is about the values that were sent, so it goes away after an edit.
  const [editedSinceSubmit, setEditedSinceSubmit] = useState<ReadonlySet<string>>(new Set());
  const inputs = useRef<Partial<Record<FormField, HTMLInputElement | null>>>({});

  function change(field: FormField | 'interval', update: Partial<Form>) {
    setForm((previous) => ({ ...previous, ...update }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setEditedSinceSubmit((previous) => new Set(previous).add(field));
  }

  /** Check a typed field when the user leaves it. Empty fields wait for the button. */
  function checkField(field: FormField, value: string) {
    if (value) setErrors((previous) => ({ ...previous, [field]: findErrors(form)[field] }));
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const found = findErrors(form);
    setErrors(found);
    setEditedSinceSubmit(new Set());
    const [first] = Object.keys(found) as FormField[];
    if (first) inputs.current[first]?.focus();
    else onSubmit(toRequest(form));
  }

  function errorOf(field: FormField): string | undefined {
    return errors[field] ?? (editedSinceSubmit.has(field) ? undefined : serverErrors[field]);
  }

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
      sx={{ display: 'grid', gap: 2 }}
    >
      <PlaceInput
        label="Origin"
        value={form.origin}
        onChange={(origin) => change('origin', { origin })}
        error={errorOf('origin')}
        inputRef={refOf('origin')}
      />
      <PlaceInput
        label="Destination"
        value={form.destination}
        onChange={(destination) => change('destination', { destination })}
        error={errorOf('destination')}
        inputRef={refOf('destination')}
      />
      <TextField
        label="Departure"
        type="datetime-local"
        value={form.departure}
        onChange={(event) => change('departure', { departure: event.target.value })}
        onBlur={() => checkField('departure', form.departure)}
        error={Boolean(errorOf('departure'))}
        helperText={errorOf('departure') ?? 'Local time at the origin'}
        inputRef={refOf('departure')}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        label="Load weight"
        value={form.load}
        onChange={(event) => change('load_lb', { load: event.target.value })}
        onBlur={() => checkField('load_lb', form.load)}
        error={Boolean(errorOf('load_lb'))}
        helperText={errorOf('load_lb') ?? 'Cargo only, without the truck and trailer'}
        inputRef={refOf('load_lb')}
        slotProps={{
          htmlInput: { inputMode: 'numeric', autoComplete: 'off' },
          input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
        }}
      />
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
      <Button type="submit" variant="contained" size="large" disabled={isLoading}>
        {isLoading ? 'Finding routes...' : 'Find the safest route'}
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

function findErrors(form: Form): FormErrors {
  return validateForm(form, new Date());
}
