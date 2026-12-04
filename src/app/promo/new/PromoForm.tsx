"use client";

import { useState } from "react";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import { createPromoCode } from "../actions";

type ValidityType = "forever" | "until_date";

function PromoFields() {
  const [validityType, setValidityType] = useState<ValidityType>("forever");

  return (
    <>
      <FormField label="код промокода" wide>
        <input
          className={formStyles.input}
          name="code"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="SUMMER25"
          maxLength={50}
          required
        />
      </FormField>

      <FormField label="тип скидки">
        <select
          className={formStyles.select}
          name="discountType"
          defaultValue="percent"
        >
          <option value="percent">процент</option>
          <option value="fixed">фиксированная сумма</option>
        </select>
      </FormField>

      <FormField label="значение скидки">
        <input
          className={formStyles.input}
          name="discountValue"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder="10"
          required
        />
      </FormField>

      <FormField label="тип использования">
        <select
          className={formStyles.select}
          name="usageType"
          defaultValue="one_time"
        >
          <option value="one_time">одноразовый</option>
          <option value="multi">многоразовый</option>
        </select>
      </FormField>

      <FormField label="ограничение по заказам">
        <select
          className={formStyles.select}
          name="orderLimit"
          defaultValue="first_only"
        >
          <option value="first_only">только на один заказ</option>
          <option value="any">на любой заказ</option>
        </select>
      </FormField>

      <FormField label="срок действия">
        <select
          className={formStyles.select}
          name="validityType"
          value={validityType}
          onChange={(event) =>
            setValidityType(event.target.value as ValidityType)
          }
        >
          <option value="forever">бессрочный</option>
          <option value="until_date">до определенной даты</option>
        </select>
      </FormField>

      {validityType === "until_date" ? (
        <FormField label="действует до">
          <input
            className={formStyles.input}
            name="validUntil"
            type="date"
            required
          />
        </FormField>
      ) : null}

      <FormField label="макс. всего использований" hint="0 = без ограничений">
        <input
          className={formStyles.input}
          name="maxUses"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          defaultValue={0}
        />
      </FormField>

      <FormField
        label="макс. использований на пользователя"
        hint="0 = не ограничено"
      >
        <input
          className={formStyles.input}
          name="maxUsesPerUser"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          defaultValue={0}
        />
      </FormField>
    </>
  );
}

export function PromoForm() {
  return (
    <ActionForm
      action={createPromoCode}
      submitLabel="создать промокод"
      pendingLabel="создаю…"
      noValidate
    >
      <PromoFields />
    </ActionForm>
  );
}
