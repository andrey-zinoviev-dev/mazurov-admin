"use client";

import {
  ActionForm,
  FormField,
  formStyles,
} from "@/components/Form";
import RowActions from "@/components/RowActions/RowActions";
import {
  updateProductDetails,
  updateProductKit,
  updateProductStock,
} from "@/app/equipment/actions";
import { formatProductKit } from "@/lib/product-kit";

type EquipmentRowActionsProps = {
  productId: number;
  productName: string;
  categoryId: number;
  categories: {
    id: number;
    name: string;
    parentName: string | null;
  }[];
  kit: string | null;
  stock: number;
};

export function EquipmentRowActions({
  productId,
  productName,
  categoryId,
  categories,
  kit,
  stock,
}: EquipmentRowActionsProps) {
  const kitItems = formatProductKit(kit);
  const kitSummary = kitItems.length > 0 ? kitItems.join(", ") : "—";

  return (
    <RowActions
      menuLabel="Действия с товаром"
      actions={[
        {
          label: "Редактировать основные параметры",
          title: `Основные параметры «${productName}»`,
          content: (
            <ActionForm
              action={updateProductDetails}
              submitLabel="сохранить"
              pendingLabel="сохраняю…"
              dismissLabel="отмена"
              noValidate
            >
              <input type="hidden" name="productId" value={productId} />
              <FormField label="название" wide>
                <input
                  className={formStyles.input}
                  name="name"
                  type="text"
                  defaultValue={productName}
                  maxLength={512}
                  autoComplete="off"
                  required
                  autoFocus
                />
              </FormField>
              <FormField label="категория" wide>
                <select
                  className={formStyles.select}
                  name="categoryId"
                  defaultValue={categoryId}
                  required
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.parentName
                        ? `${category.parentName} / ${category.name}`
                        : category.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </ActionForm>
          ),
        },
        {
          label: "Изменить комплектацию",
          title: `Комплектация «${productName}»`,
          content: (
            <>
              <div className={formStyles.summary}>
                <p className={formStyles.orderName}>{productName}</p>
                <p className={formStyles.meta}>
                  сейчас: <strong>{kitSummary}</strong>
                </p>
              </div>
              <ActionForm
                action={updateProductKit}
                submitLabel="сохранить"
                pendingLabel="сохраняю…"
                noValidate
              >
                <input type="hidden" name="productId" value={productId} />
                <FormField
                  label="комплектация"
                  hint="пустое значение уберёт комплектацию"
                  wide
                >
                  <input
                    className={formStyles.input}
                    name="kit"
                    type="text"
                    autoComplete="off"
                    defaultValue={kit ?? ""}
                    placeholder="карта SD, батарея, чехол"
                    autoFocus
                  />
                </FormField>
              </ActionForm>
            </>
          ),
        },
        {
          label: "Изменить количество в наличии",
          title: `Количество «${productName}»`,
          content: (
            <>
              <div className={formStyles.summary}>
                <p className={formStyles.orderName}>{productName}</p>
                <p className={formStyles.meta}>
                  сейчас: <strong>{stock}</strong>
                </p>
              </div>
              <ActionForm
                action={updateProductStock}
                submitLabel="сохранить"
                pendingLabel="сохраняю…"
                noValidate
              >
                <input type="hidden" name="productId" value={productId} />
                <FormField label="количество в наличии" wide>
                  <input
                    className={formStyles.input}
                    name="stock"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    defaultValue={stock}
                    required
                    autoFocus
                  />
                </FormField>
              </ActionForm>
            </>
          ),
        },
        {
          label: "Удалить товар",
          tone: "danger",
          title: `Удалить «${productName}»`,
          content: <p>скоро здесь будет удаление товара</p>,
        },
      ]}
    />
  );
}
