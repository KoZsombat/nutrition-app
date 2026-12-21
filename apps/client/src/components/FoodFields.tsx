import { macroFields, type FoodForm } from "../lib/forms";
import FormField from "./FormField";

type FoodFieldsProps = {
  value: FoodForm;
  onChange: (value: FoodForm) => void;
  idPrefix?: string;
};

export default function FoodFields({ value, onChange, idPrefix = "food" }: FoodFieldsProps) {
  return (
    <div className="flex flex-col gap-4">
      <FormField
        label="Name"
        name={`${idPrefix}-name`}
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
      />
      <div>
        <p className="num mb-2 text-[11px] uppercase tracking-wider text-muted">Per 100 g</p>
        <div className="grid grid-cols-2 gap-3">
          {macroFields.map(({ key, label }) => (
            <FormField
              key={key}
              label={label}
              name={`${idPrefix}-${key}`}
              inputMode="decimal"
              value={value[key]}
              onChange={(e) =>
                onChange({ ...value, [key]: e.target.value.replace(/[^0-9.,]/g, "") })
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
