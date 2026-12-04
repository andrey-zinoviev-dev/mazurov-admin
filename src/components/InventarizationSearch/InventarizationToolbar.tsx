"use client";

import type { InventarizationJumpOption } from "@/lib/inventarizations-query";
import type { InventarizationItemView } from "@/lib/inventarization-display";
import InventarizationSearch from "./InventarizationSearch";
import InventarizationViewFilter from "@/components/InventarizationViewFilter/InventarizationViewFilter";
import styles from "./inventarization-search.module.css";

type InventarizationToolbarProps = {
  inventarizationId: string;
  categoryId: number;
  view: InventarizationItemView;
  options: InventarizationJumpOption[];
};

export default function InventarizationToolbar({
  inventarizationId,
  categoryId,
  view,
  options,
}: InventarizationToolbarProps) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.root}>
        <InventarizationSearch
          inventarizationId={inventarizationId}
          view={view}
          options={options}
        />
      </div>
      <div className={styles.filter}>
        <InventarizationViewFilter
          inventarizationId={inventarizationId}
          categoryId={categoryId}
          view={view}
        />
      </div>
    </div>
  );
}
