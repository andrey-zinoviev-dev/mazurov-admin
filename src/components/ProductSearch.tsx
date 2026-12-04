"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import {
  Combobox,
  comboboxOptionStyles,
  type ComboboxStatus,
} from "@/components/Combobox";
import {
  searchProductsAction,
  type ProductSearchHit,
} from "@/components/product-search-actions";

export type SearchableProduct = ProductSearchHit;

type Props = {
  value: SearchableProduct | null;
  onChange: (product: SearchableProduct | null) => void;
  disabled?: boolean;
  mobileFullscreen?: boolean;
};

const DEBOUNCE_MS = 300;

type SearchResult = {
  forNeedle: string;
  items: ProductSearchHit[];
};

export function ProductSearch({ value, onChange, disabled, mobileFullscreen }: Props) {
  const requestIdRef = useRef(0);
  const [query, setQuery] = useState(value?.name ?? "");
  const [result, setResult] = useState<SearchResult | null>(null);

  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim();
  // Пустой ввод / уже выбранный товар — idle без сброса стейта в эффекте.
  const idle = !needle || Boolean(value && needle === value.name);
  const ready = !idle && result?.forNeedle === needle;
  const items = ready ? result.items : [];
  const status: ComboboxStatus = idle ? "idle" : ready ? "ready" : "loading";

  useEffect(() => {
    if (idle) return;

    const requestId = ++requestIdRef.current;
    const timer = window.setTimeout(() => {
      void searchProductsAction(needle).then((hits) => {
        if (requestId !== requestIdRef.current) return;
        setResult({ forNeedle: needle, items: hits });
      });
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [idle, needle]);

  return (
    <Combobox
      label="товар"
      placeholder="начните вводить название…"
      listAriaLabel="Результаты поиска товаров"
      disabled={disabled}
      mobileFullscreen={mobileFullscreen}
      query={query}
      onQueryChange={(next) => {
        setQuery(next);
        if (value && next !== value.name) {
          onChange(null);
        }
      }}
      items={items}
      status={status}
      getItemId={(product) => String(product.id)}
      onSelect={(product) => {
        onChange(product);
        setQuery(product.name);
        setResult(null);
      }}
      onCancel={() => {
        onChange(null);
        setResult(null);
      }}
      renderItem={(product) => (
        <>
          <span className={comboboxOptionStyles.name}>{product.name}</span>
          <span className={comboboxOptionStyles.meta}>
            {product.category} · {product.price} ₽/день
          </span>
        </>
      )}
    />
  );
}
