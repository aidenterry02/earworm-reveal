interface Choice<T> {
  value: T;
  label: string;
}

interface ChoiceGroupProps<T> {
  name: string;
  legend: string;
  choices: Choice<T>[];
  value: T;
  hint?: string;
  onChange: (value: T) => void;
}

export function ChoiceGroup<T extends string | number>(props: ChoiceGroupProps<T>) {
  const { name, legend, choices, value, hint, onChange } = props;
  return (
    <fieldset>
      <legend className="mb-2">{legend}</legend>
      <div className="flex rounded-xl bg-raised p-1">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="grid min-h-10 flex-1 cursor-pointer place-items-center rounded-lg px-1 text-center text-sm text-dim has-checked:bg-line has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-moon"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
            />
            {choice.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-2 text-sm text-dim">{hint}</p>}
    </fieldset>
  );
}
