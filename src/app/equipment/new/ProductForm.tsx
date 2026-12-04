"use client";

import { ActionForm, FormField, formStyles } from "@/components/Form";
import { createProduct } from "../actions";

export type ProductCategoryOption = {
  id: number;
  name: string;
  parent: { name: string } | null;
};

export function ProductForm({
  categories,
  defaultCategoryId,
}: {
  categories: ProductCategoryOption[];
  defaultCategoryId?: number;
}) {
  return (
    <ActionForm
      action={createProduct}
      submitLabel="добавить товар"
      pendingLabel="добавляю…"
      noValidate
    >
      <FormField label="id товара">
        <input
          className={formStyles.input}
          name="id"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          placeholder="1001"
          required
        />
      </FormField>

      <FormField label="категория">
        <select
          className={formStyles.select}
          name="categoryId"
          required
          defaultValue={defaultCategoryId ?? ""}
        >
          <option value="" disabled>
            выберите категорию
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.parent
                ? `${category.parent.name} / ${category.name}`
                : category.name}
            </option>
          ))}
        </select>
      </FormField>

      <FormField label="название" wide>
        <input
          className={formStyles.input}
          name="name"
          type="text"
          autoComplete="off"
          maxLength={512}
          placeholder="Sony FX3"
          required
        />
      </FormField>

      <FormField label="цена за день">
        <input
          className={formStyles.input}
          name="price"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder="5000"
          required
        />
      </FormField>

      <FormField label="количество в наличии">
        <input
          className={formStyles.input}
          name="stock"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          defaultValue={0}
          required
        />
      </FormField>
    </ActionForm>
  );
}
