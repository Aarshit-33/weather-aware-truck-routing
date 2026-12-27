import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import { useState, type Ref } from 'react';
import type { Place } from '../api/types';
import { usePlaceSearch } from '../hooks/usePlaceSearch';

interface Props {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
}

export function PlaceInput({ label, value, onChange, error, inputRef }: Props) {
  const [text, setText] = useState('');
  // After a place is chosen, its name is in the box and needs no new search.
  const search = usePlaceSearch(text, text !== value?.name);

  return (
    <Autocomplete
      options={search.places}
      value={value}
      onChange={(_, place) => onChange(place)}
      inputValue={text}
      onInputChange={(_, newText) => setText(newText)}
      // The server has already matched the places, including half-typed names.
      filterOptions={(places) => places}
      getOptionLabel={(place) => place.name}
      getOptionKey={(place) => `${place.lat},${place.lon}`}
      isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon}
      loading={search.isLoading}
      loadingText="Searching..."
      noOptionsText={
        search.isTooShort ? 'Type a city or address' : (search.error ?? 'No places found')
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          inputRef={inputRef}
          error={Boolean(error)}
          helperText={error}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <>
                  {search.isLoading && <CircularProgress size={18} aria-hidden />}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}
