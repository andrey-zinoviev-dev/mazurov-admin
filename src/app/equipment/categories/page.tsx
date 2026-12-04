import Link from "next/link";
import { EntityRow } from "@/components/EntityRow/EntityRow";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import RowActions from "@/components/RowActions/RowActions";
import { requireAuth } from "@/lib/auth";
import { getCategoryTree } from "@/lib/categories";
import { ProductForm } from "../new/ProductForm";
import { createSubcategory, deleteCategory, updateCategory } from "./actions";
import styles from "../page.module.css";

export default async function CategoriesPage() {
  await requireAuth();
  const groups = await getCategoryTree();

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1>Учет оборудования</h1>
          <nav className={styles.viewNav} aria-label="Режим учета оборудования">
            <Link href="/equipment" className={styles.viewLink}>товары</Link>
            <Link
              href="/equipment/categories"
              className={styles.viewLink}
              aria-current="page"
            >
              категории
            </Link>
          </nav>
        </div>
        <Link href="/equipment/categories/new" className={styles.createLink}>
          добавить раздел
        </Link>
      </header>

      {groups.length === 0 ? (
        <p className={styles.empty}>Категорий пока нет. Добавьте раздел, а затем подкатегории для товаров.</p>
      ) : null}

      {groups.map((group) => (
        <section
          key={group.id}
          className={styles.categorySection}
          aria-labelledby={`category-${group.id}`}
        >
          {[group, ...group.children].map((category) => {
            const isRoot = category.id === group.id;
            const productCount = category._count.products + (isRoot
              ? group.children.reduce((sum, child) => sum + child._count.products, 0)
              : 0);
            const deleteReason = category._count.products > 0
              ? "есть товары"
              : category._count.children > 0 ? "есть подкатегории" : null;

            return (
              <div key={category.id} className={isRoot ? undefined : styles.categoryChild}>
                <EntityRow
                  columns={4}
                  cells={[
                    {
                      label: isRoot ? "Раздел" : "Подкатегория",
                      value: isRoot ? (
                        <h2 id={`category-${group.id}`} className={styles.categoryTitle}>
                          {category.name}
                        </h2>
                      ) : category.name,
                      gridColumn: "span 3",
                    },
                    { label: "Товаров", value: productCount },
                  ]}
                  actions={
                    <RowActions
                      menuLabel={`Действия с категорией «${category.name}»`}
                      actions={[
                        ...(isRoot ? [{
                          label: "Добавить подкатегорию",
                          title: `Добавить подкатегорию в «${category.name}»`,
                          content: (
                            <ActionForm
                              action={createSubcategory}
                              submitLabel="добавить"
                              pendingLabel="добавляю…"
                              dismissLabel="отмена"
                            >
                              <input type="hidden" name="parentId" value={category.id} />
                              <p className={formStyles.meta}>
                                раздел: <strong>{category.name}</strong>
                              </p>
                              <FormField label="название" wide>
                                <input
                                  className={formStyles.input}
                                  name="name"
                                  type="text"
                                  maxLength={255}
                                  autoComplete="off"
                                  required
                                  autoFocus
                                />
                              </FormField>
                            </ActionForm>
                          ),
                        }] : [{
                          label: "Добавить товар",
                          title: `Добавить товар в «${category.name}»`,
                          content: (
                            <ProductForm
                              categories={[{
                                id: category.id,
                                name: category.name,
                                parent: { name: group.name },
                              }]}
                              defaultCategoryId={category.id}
                            />
                          ),
                        }]),
                        {
                          label: "Редактировать",
                          title: `${isRoot ? "Раздел" : "Подкатегория"} «${category.name}»`,
                          content: (
                            <ActionForm
                              action={updateCategory}
                              submitLabel="сохранить"
                              pendingLabel="сохраняю…"
                              dismissLabel="отмена"
                            >
                              <input type="hidden" name="id" value={category.id} />
                              <FormField label="название" wide>
                                <input
                                  className={formStyles.input}
                                  name="name"
                                  defaultValue={category.name}
                                  maxLength={255}
                                  autoComplete="off"
                                  required
                                />
                              </FormField>
                              {isRoot ? (
                                <input type="hidden" name="parentId" value="" />
                              ) : (
                                <FormField label="раздел" wide>
                                  <select
                                    className={formStyles.select}
                                    name="parentId"
                                    defaultValue={category.parentId ?? ""}
                                    required
                                  >
                                    {groups.map((parent) => (
                                      <option key={parent.id} value={parent.id}>{parent.name}</option>
                                    ))}
                                  </select>
                                </FormField>
                              )}
                            </ActionForm>
                          ),
                        },
                        {
                          label: deleteReason ? `Удалить (${deleteReason})` : "Удалить",
                          tone: "danger",
                          disabled: deleteReason !== null,
                          title: `Удалить «${category.name}»?`,
                          content: (
                            <ActionForm
                              action={deleteCategory}
                              submitLabel="удалить"
                              pendingLabel="удаляю…"
                              dismissLabel="отмена"
                            >
                              <input type="hidden" name="id" value={category.id} />
                              <p className={formStyles.meta}>Пустая категория «{category.name}» будет удалена.</p>
                            </ActionForm>
                          ),
                        },
                      ]}
                    />
                  }
                />
              </div>
            );
          })}
          {group.children.length === 0 ? (
            <p className={styles.empty}>В этом разделе пока нет подкатегорий.</p>
          ) : null}
          <Link
            href={`/equipment/categories/new?parentId=${group.id}`}
            className={styles.addSubcategory}
          >
            + подкатегория
          </Link>
        </section>
      ))}
    </div>
  );
}
