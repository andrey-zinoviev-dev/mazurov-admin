"use client";

import { ActionMenu, ActionMenuItem } from "@/components/ActionMenu/ActionMenu";
import {
  getInventarizationItemViewLabel,
  INVENTARIZATION_ITEM_VIEWS,
  type InventarizationItemView,
} from "@/lib/inventarization-display";

type InventarizationViewFilterProps = {
  inventarizationId: string;
  categoryId: number;
  view: InventarizationItemView;
};

function buildHref(
  inventarizationId: string,
  categoryId: number,
  view: InventarizationItemView,
) {
  const params = new URLSearchParams();
  params.set("categoryId", String(categoryId));
  if (view !== "all") {
    params.set("view", view);
  }
  return `/inventarization/${inventarizationId}?${params.toString()}`;
}

export default function InventarizationViewFilter({
  inventarizationId,
  categoryId,
  view,
}: InventarizationViewFilterProps) {
  return (
    <ActionMenu
      label="Фильтр позиций"
      triggerVariant="outline"
      menuAlign="end"
      trigger={getInventarizationItemViewLabel(view)}
    >
      {INVENTARIZATION_ITEM_VIEWS.map((option) => (
        <ActionMenuItem
          key={option.id}
          href={buildHref(inventarizationId, categoryId, option.id)}
          selected={option.id === view}
        >
          {option.label}
        </ActionMenuItem>
      ))}
    </ActionMenu>
  );
}
