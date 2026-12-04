import type { ReactNode } from "react";
import styles from "./form.module.css";

export const formStyles = styles;

type FormFieldProps = {
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
};

export function FormField({ label, hint, wide, children }: FormFieldProps) {
  return (
    <label
      className={[styles.field, wide ? styles.fieldWide : ""]
        .filter(Boolean)
        .join(" ")}
    >
      <span className={styles.label}>{label}</span>
      {children}
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </label>
  );
}
