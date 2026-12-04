"use client";

import { useActionState } from "react";
import {
  confirmInventarizationItem,
  type ConfirmInventarizationItemState,
} from "@/app/inventarization/actions";
import {
  createInventarizationDraftRow,
  isInventarizationRowDirty,
  isValidInventarizationQuantity,
  type InventarizationItemValues,
} from "@/lib/inventarization-drafts";
import { useInventarizationEditor } from "./InventarizationEditorProvider";

type Options = InventarizationItemValues & {
  itemId: string;
  canEdit: boolean;
};

export function useInventarizationItemEditor({ itemId, actualQty, comment, canEdit }: Options) {
  const { store, state } = useInventarizationEditor();
  const initial = { actualQty, comment: comment?.trim() || null };
  const row = (canEdit ? state.rows[itemId] : undefined) ?? createInventarizationDraftRow(initial);

  const [, formAction, pending] = useActionState<ConfirmInventarizationItemState, FormData>(
    async (previous, formData) => {
      const draft = {
        quantity: String(formData.get("actualQty") ?? ""),
        comment: String(formData.get("comment") ?? ""),
      };
      if (!canEdit || !store.startSaving(itemId, initial, draft)) {
        return { error: "Дождитесь завершения текущего сохранения" };
      }

      const forms = Array.from(document.querySelectorAll<HTMLFormElement>("form[data-inventarization-item]"));
      const ids = forms.map((form) => form.dataset.inventarizationItem!);
      const index = ids.indexOf(itemId);
      const form = forms[index];
      const focusTargets = [...ids.slice(index + 1), ...ids.slice(0, index).reverse()];

      try {
        const result = await confirmInventarizationItem(previous, formData);
        if (result.ok && result.item) {
          store.saved(itemId, result.item);
        } else {
          store.failed(itemId, result.error ?? "Не удалось подтвердить позицию");
        }
        return result;
      } catch {
        const error = "Не удалось подтвердить позицию. Попробуйте ещё раз";
        store.failed(itemId, error);
        return { error };
      } finally {
        // A filtered view can remove the saved row; keep focus in the list.
        requestAnimationFrame(() => {
          if (form?.isConnected || document.activeElement !== document.body) return;
          for (const id of focusTargets) {
            const input = document.querySelector<HTMLInputElement>(
              `form[data-inventarization-item="${id}"] input[name="actualQty"]`,
            );
            if (input && !input.disabled) {
              input.focus({ preventScroll: true });
              return;
            }
          }
          document.querySelector<HTMLElement>("[data-inventarization-empty]")
            ?.focus({ preventScroll: true });
        });
      }
    },
    {},
  );

  const valid = isValidInventarizationQuantity(row.draft.quantity);
  const confirmed = row.saved.actualQty !== null && !isInventarizationRowDirty(row);
  const saving = row.pending || pending;
  const locked = !canEdit || state.completing;

  return {
    formAction,
    quantity: canEdit ? row.draft.quantity : String(actualQty ?? ""),
    comment: canEdit ? row.draft.comment : comment ?? "",
    changeQuantity: (value: string) => store.edit(itemId, initial, "quantity", value),
    changeComment: (value: string) => store.edit(itemId, initial, "comment", value),
    quantityError: row.draft.quantity !== "" && !valid
      ? "Введите целое число от 0 до 2147483647"
      : undefined,
    error: row.error,
    locked,
    saving,
    confirmed,
    canConfirm: !locked && !saving && valid && !confirmed,
  };
}
