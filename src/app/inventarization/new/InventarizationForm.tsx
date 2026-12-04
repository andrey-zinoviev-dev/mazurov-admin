"use client";

import { ActionForm, FormField, formStyles } from "@/components/Form";
import { createInventarization } from "../actions";

function todayInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function InventarizationForm() {
  return (
    <ActionForm
      action={createInventarization}
      submitLabel="начать инвентаризацию"
      pendingLabel="создаю…"
      noValidate
    >
      <FormField label="дата проверки">
        <input
          className={formStyles.input}
          name="date"
          type="date"
          defaultValue={todayInputValue()}
          required
        />
      </FormField>

      <FormField label="проверяющий">
        <input
          className={formStyles.input}
          name="inspector"
          type="text"
          autoComplete="name"
          maxLength={255}
          placeholder="Андрей Мазуров"
          required
        />
      </FormField>

      <FormField
        label="общий комментарий"
        hint="ассортимент фиксируется при создании — новые товары в эту ревизию не войдут"
        wide
      >
        <input
          className={formStyles.input}
          name="comment"
          type="text"
          autoComplete="off"
          placeholder="Плановая проверка оборудования"
        />
      </FormField>
    </ActionForm>
  );
}
