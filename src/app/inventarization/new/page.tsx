import Link from "next/link";
import { InventarizationForm } from "./InventarizationForm";
import styles from "./page.module.css";

export default function NewInventarizationPage() {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Link href="/inventarization" className={styles.backLink}>
          ← все инвентаризации
        </Link>
        <h1>Начать инвентаризацию</h1>
      </div>

      <InventarizationForm />
    </div>
  );
}
