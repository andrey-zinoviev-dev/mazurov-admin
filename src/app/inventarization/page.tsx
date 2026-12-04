import Link from "next/link";
import { Status } from "@/components/Status/Status";
import { getInventarizations } from "@/lib/inventarizations-query";
import {
  formatInventarizationDate,
  formatInventarizationNumber,
  getInventarizationStatusView,
} from "@/lib/inventarization-display";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function InventarizationPage() {
  const inventarizations = await getInventarizations();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Инвентаризации</h1>
        <Link href="/inventarization/new" className={styles.createLink}>
          начать инвентаризацию
        </Link>
      </div>

      {inventarizations.length === 0 ? (
        <p className={styles.empty}>пока нет инвентаризаций</p>
      ) : (
        <ul className={styles.list}>
          {inventarizations.map((inventarization) => {
            const href = `/inventarization/${inventarization.id}`;
            const status = getInventarizationStatusView(inventarization.status);
            const number = formatInventarizationNumber(inventarization.id);

            return (
              <li key={inventarization.id.toString()} className={styles.item}>
                <Link href={href} className={styles.row}>
                  <div className={styles.cell}>
                    <span className={styles.cellLabel}>дата проверки</span>
                    <div className={styles.identity}>
                      <span className={styles.date}>
                        {formatInventarizationDate(inventarization.date)}
                      </span>
                      <p className={styles.number}>инвентаризация № {number}</p>
                    </div>
                  </div>

                  <div className={styles.cell}>
                    <span className={styles.cellLabel}>проверяющий</span>
                    <span className={styles.cellValue}>
                      {inventarization.inspector}
                    </span>
                  </div>

                  <div className={styles.cell}>
                    <span className={styles.cellLabel}>статус</span>
                    <span className={styles.cellValue}>
                      <Status label={status.label} tone={status.tone} />
                    </span>
                  </div>

                  <div className={styles.cell}>
                    <span className={styles.cellLabel}>последнее изменение</span>
                    <span className={styles.cellValue}>
                      {formatInventarizationDate(inventarization.updatedAt)}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
