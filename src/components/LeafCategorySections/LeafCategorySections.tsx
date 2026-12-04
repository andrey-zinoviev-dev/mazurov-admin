import type { ReactNode } from "react";
import styles from "./leaf-category-sections.module.css";

interface LeafCategorySectionsProps {
  children: ReactNode;
}

interface LeafCategorySectionProps {
  title: string;
  meta?: ReactNode;
  /** 0–100. When set, renders a circular progress ring with the percent in the center. */
  progressPercent?: number;
  children: ReactNode;
}

const RING_SIZE = 36;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function LeafCategorySections({ children }: LeafCategorySectionsProps) {
  return <div className={styles.sections}>{children}</div>;
}

export function LeafCategorySection({
  title,
  meta,
  progressPercent,
  children,
}: LeafCategorySectionProps) {
  const clamped =
    progressPercent == null
      ? null
      : Math.min(100, Math.max(0, progressPercent));
  const dashOffset =
    clamped == null
      ? 0
      : RING_CIRCUMFERENCE - (clamped / 100) * RING_CIRCUMFERENCE;

  return (
    <section className={styles.section}>
      <header className={styles.sectionHeader}>
        <div className={styles.sectionTitleRow}>
          <h2 className={styles.sectionTitle}>{title}</h2>
          <div className={styles.sectionMeta}>
            {clamped != null ? (
              <div
                className={styles.progressRing}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={clamped}
                aria-label={`Прогресс: ${clamped}%`}
              >
                <svg
                  className={styles.progressRingSvg}
                  viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                  aria-hidden
                >
                  <circle
                    className={styles.progressRingTrack}
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth={RING_STROKE}
                  />
                  <circle
                    className={styles.progressRingFill}
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth={RING_STROKE}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className={styles.progressRingValue}>{clamped}%</span>
              </div>
            ) : null}
            {meta}
          </div>
        </div>
      </header>
      {children}
    </section>
  );
}
