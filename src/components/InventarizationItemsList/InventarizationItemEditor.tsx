"use client";

import { useId } from "react";
import { EntityRow } from "@/components/EntityRow/EntityRow";
import { EntityRowMedia } from "@/components/EntityRow/EntityRowMedia";
import { formStyles } from "@/components/Form";
import { useInventarizationItemEditor } from "./useInventarizationItemEditor";
import styles from "./inventarization-inline-editor.module.css";

type InventarizationItemEditorProps = {
  itemId: string;
  productId: number;
  productName: string;
  expectedStock: number;
  actualQty: number | null;
  comment: string | null;
  canEdit: boolean;
};

export default function InventarizationItemEditor({
  itemId, productId, productName, expectedStock, actualQty, comment, canEdit,
}: InventarizationItemEditorProps) {
  const editor = useInventarizationItemEditor({ itemId, actualQty, comment, canEdit });
  const hintId = useId();
  const errorId = useId();

  return (
    <form
      action={editor.formAction}
      className={styles.form}
      data-inventarization-item={itemId}
      aria-label={`Подтверждение «${productName}»`}
      aria-busy={editor.saving}
    >
      <input type="hidden" name="itemId" value={itemId} />
      <EntityRow
        className={styles.row}
        actionsClassName={styles.rowActions}
        cells={[
          {
            label: "Товар",
            value: (
              <EntityRowMedia
                imageUrl={`https://storage.yandexcloud.net/mazurovbucket/${productId}.jpg`}
                title={productName}
              />
            ),
          },
          {
            label: "Количество",
            value: (
              <div className={formStyles.field}>
                <input
                  className={`${formStyles.boxedInput} ${styles.input}`}
                  name="actualQty"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  enterKeyHint="done"
                  autoComplete="off"
                  placeholder="количество"
                  value={editor.quantity}
                  onChange={(event) => editor.changeQuantity(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label={`Фактическое количество: ${productName}`}
                  aria-describedby={`${hintId}${editor.quantityError ? ` ${errorId}` : ""}`}
                  aria-invalid={Boolean(editor.quantityError)}
                  disabled={editor.locked}
                  readOnly={editor.saving}
                  required
                />
                <p id={hintId} className={styles.hint}>по учёту: {expectedStock}</p>
                {editor.quantityError ? (
                  <p id={errorId} className={formStyles.error} role="alert">{editor.quantityError}</p>
                ) : null}
              </div>
            ),
          },
          {
            label: "Комментарий",
            value: (
              <input
                className={`${formStyles.boxedInput} ${styles.input}`}
                name="comment"
                type="text"
                enterKeyHint="done"
                autoComplete="off"
                placeholder="комментарий…"
                value={editor.comment}
                onChange={(event) => editor.changeComment(event.target.value)}
                aria-label={`Комментарий: ${productName}`}
                disabled={editor.locked}
                readOnly={editor.saving}
              />
            ),
          },
        ]}
        actions={
          <button
            type="submit"
            className={`${formStyles.submit} ${styles.confirm}`}
            disabled={!editor.canConfirm}
          >
            {editor.saving ? "Сохраняю…" : editor.confirmed ? "Подтверждено" : "Подтвердить"}
          </button>
        }
      />
      {editor.error ? <p className={formStyles.error} role="alert">{editor.error}</p> : null}
    </form>
  );
}
