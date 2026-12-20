import type { InputHTMLAttributes } from "react";

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
};

export default function FormField({
  label,
  name,
  className = "",
  ...inputProps
}: FormFieldProps) {
  return (
    <label htmlFor={name} className="field-box">
      <span className="field-label">{label}</span>
      <input id={name} name={name} className={`field ${className}`} {...inputProps} />
    </label>
  );
}
