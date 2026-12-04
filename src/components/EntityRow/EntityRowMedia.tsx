import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./entity-row.module.css";

export type EntityRowMediaProps = {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  imageUrl?: string | null;
};

export function EntityRowMedia({
  title,
  subtitle,
  badge,
  imageUrl,
}: EntityRowMediaProps) {
  return (
    <div className={styles.media}>
      {imageUrl ? (
        <div className={styles.thumb}>
          <Image
            src={imageUrl}
            alt=""
            width={72}
            height={72}
            className={styles.thumbImage}
          />
        </div>
      ) : null}

      <div className={styles.identity}>
        <div className={styles.titleRow}>
          <span className={styles.title}>{title}</span>
          {badge == null || badge === false || badge === ""
            ? null
            : typeof badge === "string" || typeof badge === "number" ? (
                <span className={styles.badge}>{badge}</span>
              ) : (
                badge
              )}
        </div>
        {subtitle == null || subtitle === false || subtitle === "" ? null : (
          <p className={styles.subtitle}>{subtitle}</p>
        )}
      </div>
    </div>
  );
}
