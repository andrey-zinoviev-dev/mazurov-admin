import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import styles from "./entity-row.module.css";

export type EntityRowCell = {
  label: string;
  value: ReactNode;
  /** CSS grid-column, e.g. "1 / 3" or "span 2". */
  gridColumn?: string;
};

export type EntityRowProps = {
  cells: EntityRowCell[];
  /** Grid track count. Defaults to cells.length. */
  columns?: number;
  actions?: ReactNode;
  href?: string;
  className?: string;
  actionsClassName?: string;
};

export function EntityRow({ cells, columns, actions, href, className, actionsClassName }: EntityRowProps) {
  const mainStyle = {
    "--entity-cols": columns ?? cells.length,
  } as CSSProperties;

  const body = (
    <dl className={styles.main} style={mainStyle}>
      {cells.map((cell) => (
        <div
          key={cell.label}
          className={styles.cell}
          style={
            cell.gridColumn ? { gridColumn: cell.gridColumn } : undefined
          }
        >
          <dt className={styles.cellLabel}>{cell.label}</dt>
          <dd className={styles.cellValue}>{cell.value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <article className={[styles.row, className].filter(Boolean).join(" ")}>
      {href ? (
        <Link href={href} className={styles.mainLink}>
          {body}
        </Link>
      ) : (
        body
      )}

      {actions != null ? (
        <div className={[styles.actions, actionsClassName].filter(Boolean).join(" ")}>{actions}</div>
      ) : null}
    </article>
  );
}
