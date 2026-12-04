"use client";

import { useState } from "react";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import {
  ProductSearch,
  type SearchableProduct,
} from "@/components/ProductSearch";
import { addOrderItem } from "@/app/orders/actions";

type AddOrderItemFormProps = {
  orderId: string;
};

export function AddOrderItemForm({ orderId }: AddOrderItemFormProps) {
  const [product, setProduct] = useState<SearchableProduct | null>(null);

  return (
    <ActionForm
      action={addOrderItem}
      submitLabel="добавить товар"
      pendingLabel="добавляю…"
    >
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="productId" value={product?.id ?? ""} />
      <div className={formStyles.fieldWide}>
        <ProductSearch value={product} onChange={setProduct} />
      </div>
      <FormField label="количество" wide>
        <input
          className={formStyles.input}
          name="quantity"
          type="number"
          min={1}
          step={1}
          defaultValue={1}
          required
        />
      </FormField>
    </ActionForm>
  );
}
