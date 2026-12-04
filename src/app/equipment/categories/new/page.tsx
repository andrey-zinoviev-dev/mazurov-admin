import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import { requireAuth } from "@/lib/auth";
import { getRootCategories } from "@/lib/categories";
import { createCategory } from "../actions";
import styles from "../../new/page.module.css";

export default async function NewCategoryPage({
  searchParams,
}: PageProps<"/equipment/categories/new">) {
  await requireAuth();
  const categories = await getRootCategories();
  const query = await searchParams;
  const rawParentId = Array.isArray(query.parentId) ? query.parentId[0] : query.parentId;
  const parent = rawParentId
    ? categories.find((category) => String(category.id) === rawParentId)
    : undefined;
  if (rawParentId && !parent) notFound();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/equipment/categories" className={styles.backLink}>
          ← все категории
        </Link>
        <h1>Добавить категорию</h1>
      </header>

      <ActionForm
        action={createCategory}
        submitLabel="добавить"
        pendingLabel="добавляю…"
      >
        <FormField label="название" wide>
          <input
            className={formStyles.input}
            name="name"
            type="text"
            autoComplete="off"
            maxLength={255}
            required
          />
        </FormField>
        <FormField label="раздел" hint="Выберите раздел для подкатегории или создайте новый раздел." wide>
          <select
            className={formStyles.select}
            name="parentId"
            defaultValue={parent?.id ?? ""}
          >
            <option value="">Новый раздел</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </FormField>
      </ActionForm>
    </div>
  );
}
