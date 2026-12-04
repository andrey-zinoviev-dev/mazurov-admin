"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Combobox,
  comboboxOptionStyles,
} from "@/components/Combobox";
import type { InventarizationItemView } from "@/lib/inventarization-display";
import type { InventarizationJumpOption } from "@/lib/inventarizations-query";

const MAX_RESULTS = 12;

type InventarizationSearchProps = {
  inventarizationId: string;
  view?: InventarizationItemView;
  options: InventarizationJumpOption[];
};

export default function InventarizationSearch({
  inventarizationId,
  view = "all",
  options,
}: InventarizationSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const items = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (!needle) return [];

    const productId = Number(needle);
    const searchById = Number.isInteger(productId) && productId > 0;

    return options
      .filter((option) => {
        if (option.productName.toLowerCase().includes(needle)) return true;
        if (option.leafCategoryName.toLowerCase().includes(needle)) return true;
        if (option.rootCategoryName.toLowerCase().includes(needle)) return true;
        if (searchById && option.productId === productId) return true;
        return false;
      })
      .slice(0, MAX_RESULTS);
  }, [deferredQuery, options]);

  return (
    <Combobox
      label="найти оборудование"
      placeholder="название, категория или id…"
      listAriaLabel="Результаты поиска по инвентаризации"
      iconTrigger
      query={query}
      onQueryChange={setQuery}
      items={items}
      status="ready"
      emptyHint="начните вводить…"
      emptyResultText="ничего не найдено"
      getItemId={(option) => option.itemId}
      onSelect={(option) => {
        setQuery("");
        const params = new URLSearchParams();
        params.set("categoryId", String(option.rootCategoryId));
        params.set("focus", option.itemId);
        if (view !== "all") {
          params.set("view", view);
        }
        router.push(
          `/inventarization/${inventarizationId}?${params.toString()}`,
        );
      }}
      onCancel={() => {
        setQuery("");
      }}
      renderItem={(option) => (
        <>
          <span className={comboboxOptionStyles.name}>
            {option.productName}
          </span>
          <span className={comboboxOptionStyles.meta}>
            {option.rootCategoryName} / {option.leafCategoryName}
            {option.checked ? " · проверено" : ""}
          </span>
        </>
      )}
    />
  );
}
