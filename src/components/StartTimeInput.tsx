import { useState } from 'react';
import { clampStart, MAX_START_SECONDS } from '../services/defaults';

interface StartTimeInputProps {
  label: string;
  value: number;
  onChange: (seconds: number) => void;
}

/** A seconds field that lets you clear it while typing and only saves valid times. */
export function StartTimeInput({ label, value, onChange }: StartTimeInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-1.5 text-dim">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_START_SECONDS}
        aria-label={label}
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value);
          if (event.target.value !== '') onChange(clampStart(Number(event.target.value)));
        }}
        onBlur={() => setDraft(null)}
        className="h-10 w-16 rounded-lg bg-raised text-center text-base text-ink tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      s
    </span>
  );
}
