"use client";

import { useState } from "react";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import { ActionMenu, ActionMenuItem } from "@/components/ActionMenu/ActionMenu";
import { updateProduct, type EditableProductValues } from "../actions";
import type { ProductCategoryOption } from "../new/ProductForm";
import styles from "./page.module.css";

function toDraft(product: EditableProductValues) {
  return {
    name: product.name,
    categoryId: String(product.categoryId),
    price: product.price,
    stock: String(product.stock),
    kit: product.kit ?? "",
  };
}

function formatCategory(category: ProductCategoryOption) {
  return category.parent ? `${category.parent.name} / ${category.name}` : category.name;
}

export function ProductEditForm({
  productId,
  initialProduct,
  categories,
}: {
  productId: number;
  initialProduct: EditableProductValues;
  categories: ProductCategoryOption[];
}) {
  const [saved, setSaved] = useState(initialProduct);
  const [draft, setDraft] = useState(() => toDraft(initialProduct));
  const [savedMessage, setSavedMessage] = useState(false);
  const selectedCategory = categories.find((category) => String(category.id) === draft.categoryId);
  const categoryLabel = selectedCategory ? formatCategory(selectedCategory) : "Выберите категорию";
  const dirty = draft.name.trim() !== saved.name
    || Number(draft.categoryId) !== saved.categoryId
    || draft.price.trim() === ""
    || Number(draft.price.replace(",", ".")) !== Number(saved.price)
    || draft.stock.trim() === ""
    || Number(draft.stock) !== saved.stock
    || draft.kit.trim() !== (saved.kit ?? "");

  function change(field: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setSavedMessage(false);
  }

  return (
    <div>
      <ActionForm
        action={updateProduct}
        submitLabel="Сохранить результаты"
        pendingLabel="Сохраняю…"
        submitDisabled={!dirty}
        dismissLabel="Отменить изменения"
        onDismiss={() => {
          setDraft(toDraft(saved));
          setSavedMessage(false);
        }}
        onSuccess={(result) => {
          if (result.product) {
            setSaved(result.product);
            setDraft(toDraft(result.product));
            setSavedMessage(true);
          }
        }}
      >
        {(pending) => (
          <>
            <input type="hidden" name="productId" value={productId} />
            <FormField label="название" wide>
              <input
                className={formStyles.boxedInput}
                name="name"
                type="text"
                value={draft.name}
                onChange={(event) => change("name", event.target.value)}
                maxLength={512}
                autoComplete="off"
                disabled={pending}
                required
              />
            </FormField>
            <div className={`${formStyles.field} ${formStyles.fieldWide}`}>
              <span className={formStyles.label}>категория</span>
              <input type="hidden" name="categoryId" value={draft.categoryId} disabled={pending} />
              <ActionMenu
                label={`Категория товара: ${categoryLabel}`}
                trigger={categoryLabel}
                triggerVariant="outline"
                menuAlign="start"
                disabled={pending || categories.length === 0}
                fullWidth
              >
                {categories.map((category) => (
                  <ActionMenuItem
                    key={category.id}
                    selected={String(category.id) === draft.categoryId}
                    onSelect={() => change("categoryId", String(category.id))}
                  >
                    {formatCategory(category)}
                  </ActionMenuItem>
                ))}
              </ActionMenu>
            </div>
            <FormField label="цена за день, ₽" hint="до двух знаков после запятой">
              <input
                className={formStyles.boxedInput}
                name="price"
                type="text"
                inputMode="decimal"
                pattern="[0-9]+([.,][0-9]{1,2})?"
                value={draft.price}
                onChange={(event) => change("price", event.target.value)}
                disabled={pending}
                required
              />
            </FormField>
            <FormField label="количество в наличии">
              <input
                className={formStyles.boxedInput}
                name="stock"
                type="number"
                inputMode="numeric"
                min={0}
                max={2_147_483_647}
                step={1}
                value={draft.stock}
                onChange={(event) => change("stock", event.target.value)}
                disabled={pending}
                required
              />
            </FormField>
            <FormField label="комплектация" hint="пустое значение уберёт комплектацию" wide>
              <textarea
                className={`${formStyles.boxedInput} ${styles.kit}`}
                name="kit"
                rows={3}
                value={draft.kit}
                onChange={(event) => change("kit", event.target.value)}
                disabled={pending}
              />
            </FormField>
          </>
        )}
      </ActionForm>
      {savedMessage ? <p className={styles.success} role="status">Изменения сохранены</p> : null}
    </div>
  );
}
