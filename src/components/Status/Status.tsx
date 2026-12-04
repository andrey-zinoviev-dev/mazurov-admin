import type { StatusTone } from "@/lib/status";
import styles from "./status.module.css";

type StatusProps = {
  label: string;
  tone: StatusTone;
  className?: string;
};

export function Status({ label, tone, className }: StatusProps) {
  return (
    <span
      className={[styles.status, className].filter(Boolean).join(" ")}
      data-tone={tone}
    >
      <span className={styles.dot} aria-hidden />
      {label}
    </span>
  );
}
