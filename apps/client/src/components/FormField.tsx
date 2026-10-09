import type { InputHTMLAttributes } from "react";

type FormFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
};

export default function FormField({ label, name, className = "", ...inputProps }: FormFieldProps) {
  return (
    <label htmlFor={name} className="block">
      <span className="block mb-2 text-sm font-medium text-ink-2">{label}</span>
      <input id={name} name={name} className={`field text-sm ${className}`} {...inputProps} />
    </label>
  );
}
