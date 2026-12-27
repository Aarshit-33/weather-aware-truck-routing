import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import TextField, { type TextFieldProps } from '@mui/material/TextField';
import { useState, type Ref } from 'react';
import type { Place } from '../api/types';
import { usePlaceSearch } from '../hooks/usePlaceSearch';

interface Props {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** The user is typing, so an error about the old text no longer applies. */
  onTyping: () => void;
  onLeave: () => void;
  error?: string;
  hint?: string;
  variant?: TextFieldProps['variant'];
  inputRef?: Ref<HTMLInputElement>;
}

export function PlaceInput(props: Props) {
  const { label, value, onChange, onTyping, onLeave, error, hint, variant, inputRef } = props;
  const [text, setText] = useState('');
  // After a place is chosen, its name is in the box and needs no new search.
  const search = usePlaceSearch(text, text !== value?.name);

  return (
    <Autocomplete
      options={search.places}
      value={value}
      onChange={(_, place) => onChange(place)}
      inputValue={text}
      onInputChange={(_, newText, reason) => {
        setText(newText);
        if (reason === 'input') onTyping();
      }}
      onBlur={onLeave}
      // The server has already matched the places, including half-typed names.
      filterOptions={(places) => places}
      getOptionLabel={(place) => place.name}
      getOptionKey={(place) => `${place.lat},${place.lon}`}
      isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon}
      // The bar is narrow, so the names there need all the room they can get.
      forcePopupIcon={variant !== 'filled'}
      // A list as narrow as the field would cut the names off.
      slotProps={{ popper: { style: { minWidth: 260 }, placement: 'bottom-start' } }}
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
          helperText={error ?? hint}
          variant={variant}
          slotProps={{
            ...params.slotProps,
            inputLabel: {
              ...params.slotProps.inputLabel,
              shrink: variant === 'filled' || undefined,
            },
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
