"use client";

import { useActionState } from "react";
import { confirmInventarization, type ConfirmInventarizationState } from "@/app/inventarization/actions";
import { hasUnsavedInventarizationRows } from "@/lib/inventarization-drafts";
import { useInventarizationEditor } from "@/components/InventarizationItemsList/InventarizationEditorProvider";
import styles from "./inventarization-complete.module.css";

type InventarizationCompleteProps = {
  inventarizationId: string;
  checked: number;
  total: number;
  completed?: boolean;
};

export default function InventarizationComplete({
  inventarizationId,
  checked,
  total,
  completed = false,
}: InventarizationCompleteProps) {
  const { store, state: editorState } = useInventarizationEditor();
  const canComplete = !completed && total > 0 && checked === total;
  const unsaved = hasUnsavedInventarizationRows(editorState.rows);

  const [state, formAction, pending] = useActionState<ConfirmInventarizationState, FormData>(
    async (previous, formData) => {
      if (!canComplete || !store.beginCompletion()) {
        return { error: "Сначала подтвердите изменения во всех строках и дождитесь их сохранения" };
      }
      try {
        return await confirmInventarization(previous, formData);
      } catch {
        return { error: "Не удалось завершить инвентаризацию. Попробуйте ещё раз" };
      } finally {
        store.endCompletion();
      }
    },
    {},
  );

  if (completed) {
    return (
      <div className={styles.block}>
        <p className={styles.done}>
          Инвентаризация завершена — остатки в учёте обновлены
        </p>
      </div>
    );
  }

  if (!canComplete) {
    return null;
  }

  return (
    <div className={styles.block}>
      <p className={styles.hint}>
        {unsaved
          ? "подтвердите изменения во всех строках и дождитесь их сохранения"
          : "все позиции проверены — фактические количества запишутся в остатки товаров"}
      </p>
      {state.error ? <p className={styles.error} role="alert">{state.error}</p> : null}
      <form action={formAction}>
        <input type="hidden" name="inventarizationId" value={inventarizationId} />
        <button type="submit" className={styles.submit} disabled={pending || editorState.completing || unsaved}>
          {pending ? "завершаю…" : "Завершить проверку"}
        </button>
      </form>
    </div>
  );
}
