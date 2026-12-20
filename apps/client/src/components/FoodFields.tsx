import { macroFields, type FoodForm } from "../lib/forms";
import FormField from "./FormField";

type FoodFieldsProps = {
  value: FoodForm;
  onChange: (value: FoodForm) => void;
  idPrefix?: string;
};

export default function FoodFields({ value, onChange, idPrefix = "food" }: FoodFieldsProps) {
  return (
    <div className="stack" style={{ gap: 12 }}>
      <FormField
        label="Name"
        name={`${idPrefix}-name`}
        value={value.name}
        onChange={(event) => onChange({ ...value, name: event.target.value })}
      />
      <div>
        <p className="field-label" style={{ marginBottom: 6 }}>
          Per 100 g
        </p>
        <div className="grid grid-cols-2 gap-3">
          {macroFields.map(({ key, label }) => (
            <FormField
              key={key}
              label={label}
              name={`${idPrefix}-${key}`}
              inputMode="decimal"
              value={value[key]}
              onChange={(event) =>
                onChange({ ...value, [key]: event.target.value.replace(/[^0-9.,]/g, "") })
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
