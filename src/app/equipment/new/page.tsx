import Link from "next/link";
import { formStyles } from "@/components/Form";
import { getLeafCategories } from "@/lib/categories";
import { ProductForm } from "./ProductForm";
import styles from "./page.module.css";

export default async function NewEquipmentPage() {
  const categories = await getLeafCategories();

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Link href="/equipment" className={styles.backLink}>
          ← все оборудование
        </Link>
        <h1>Добавить товар</h1>
      </div>

      {categories.length > 0 ? (
        <ProductForm categories={categories} />
      ) : (
        <div className={formStyles.summary}>
          <p className={formStyles.meta}>Для добавления товара сначала создайте раздел и подкатегорию.</p>
          <Link href="/equipment/categories" className={styles.backLink}>
            настроить категории →
          </Link>
        </div>
      )}
    </div>
  );
}
