"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Combobox,
  comboboxOptionStyles,
  type ComboboxStatus,
} from "./Combobox";
import { Status } from "./Status/Status";
import {
  searchOrdersAction,
  type OrderSearchHit,
} from "./orders-search-actions";
import styles from "./orders-search.module.css";

const DEBOUNCE_MS = 300;

type SearchResult = {
  forNeedle: string;
  items: OrderSearchHit[];
  error?: string;
};

export function OrdersSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const needle = query.trim();
  const ready = Boolean(needle) && result?.forNeedle === needle;
  const items = ready ? result.items : [];
  const status: ComboboxStatus = !needle ? "idle" : ready ? "ready" : "loading";

  useEffect(() => {
    if (!needle) return;

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const hits = await searchOrdersAction(needle);
        if (active) setResult({ forNeedle: needle, items: hits });
      } catch {
        if (active) {
          setResult({
            forNeedle: needle,
            items: [],
            error: "не удалось найти заказы. Попробуйте ещё раз",
          });
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [needle]);

  return (
    <div className={styles.wrap}>
      <Combobox
        label="поиск заказов"
        placeholder="номер, телефон или имя клиента…"
        listAriaLabel="Результаты поиска заказов"
        query={query}
        onQueryChange={setQuery}
        items={items}
        status={status}
        emptyHint="введите номер заказа, телефон или имя клиента"
        emptyResultText={ready && result.error ? result.error : "заказы не найдены"}
        getItemId={(order) => order.id}
        onSelect={(order) => {
          setQuery("");
          setResult(null);
          router.push(`/orders/${order.id}`);
        }}
        onCancel={() => {
          setQuery("");
          setResult(null);
        }}
        renderItem={(order) => (
          <>
            <span className={comboboxOptionStyles.top}>
              <span className={comboboxOptionStyles.name}>
                Заказ {order.orderNumber}
              </span>
              <Status label={order.statusLabel} tone={order.statusTone} />
            </span>
            <span className={comboboxOptionStyles.meta}>
              {order.secondary} · {order.totalLabel} ₽
            </span>
          </>
        )}
      />
    </div>
  );
}
