import Link from "next/link";
import { notFound } from "next/navigation";
import { getRootCategories } from "@/lib/categories";
import InventarizationComplete from "@/components/InventarizationComplete/InventarizationComplete";
import InventarizationItemsList from "@/components/InventarizationItemsList/InventarizationItemsList";
import { InventarizationEditorProvider } from "@/components/InventarizationItemsList/InventarizationEditorProvider";
import InventarizationToolbar from "@/components/InventarizationSearch/InventarizationToolbar";
import RootCategoryNav from "@/components/RootCategoryNav/RootCategoryNav";
import { Status } from "@/components/Status/Status";
import { parseCategoryId } from "@/helpers/equipment";
import {
  formatInventarizationDate,
  formatInventarizationNumber,
  formatInventarizationProgressPercent,
  getInventarizationStatusView,
  parseInventarizationItemView,
} from "@/lib/inventarization-display";
import {
  getInventarizationById,
  getInventarizationJumpOptions,
  getInventarizationProgress,
} from "@/lib/inventarizations-query";
import styles from "./page.module.css";

function parseInventarizationId(raw: string): bigint | null {
  try {
    const id = BigInt(raw);
    if (id <= BigInt(0)) return null;
    return id;
  } catch {
    return null;
  }
}

function parseFocusItemId(raw: string | string[] | undefined): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = (value ?? "").trim();
  if (!trimmed) return undefined;
  try {
    const id = BigInt(trimmed);
    if (id <= BigInt(0)) return undefined;
    return id.toString();
  } catch {
    return undefined;
  }
}

export default async function InventarizationDetailPage({
  params,
  searchParams,
}: PageProps<"/inventarization/[id]">) {
  const { id: rawId } = await params;
  const inventarizationId = parseInventarizationId(rawId);
  if (inventarizationId == null) notFound();

  const [inventarization, progress, parentCategories, jumpOptions] =
    await Promise.all([
      getInventarizationById(inventarizationId),
      getInventarizationProgress(inventarizationId),
      getRootCategories(),
      getInventarizationJumpOptions(inventarizationId),
    ]);

  if (!inventarization) notFound();

  const query = await searchParams;
  const categoryId = parseCategoryId(
    query.categoryId,
    parentCategories[0]?.id ?? 1,
  );
  const view = parseInventarizationItemView(query.view);
  const focusItemId = parseFocusItemId(query.focus);
  const status = getInventarizationStatusView(inventarization.status);
  const number = formatInventarizationNumber(inventarization.id);

  const navCategories = parentCategories.map((category) => {
    const rootProgress = progress.byRoot.get(category.id) ?? {
      checked: 0,
      total: 0,
    };
    return {
      id: category.id,
      name: category.name,
      progressLabel:
        rootProgress.total > 0
          ? formatInventarizationProgressPercent(
              rootProgress.checked,
              rootProgress.total,
            )
          : undefined,
    };
  });

  return (
    <InventarizationEditorProvider key={inventarizationId.toString()}>
      <div className={styles.page}>
        <div className={styles.header}>
          <Link href="/inventarization" className={styles.backLink}>
            ← все инвентаризации
          </Link>

          <h1>Инвентаризация № {number}</h1>
        </div>

        <dl className={styles.meta}>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>дата проверки</dt>
            <dd className={styles.metaValue}>
              {formatInventarizationDate(inventarization.date)}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>проверяющий</dt>
            <dd className={styles.metaValue}>{inventarization.inspector}</dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>общий комментарий</dt>
            <dd className={styles.metaValue}>
              {inventarization.comment?.trim() ? inventarization.comment : "—"}
            </dd>
          </div>
          <div className={styles.metaItem}>
            <dt className={styles.metaLabel}>статус</dt>
            <dd className={styles.metaValue}>
              <Status label={status.label} tone={status.tone} />
            </dd>
          </div>
        </dl>

        <p className={styles.progress}>
          Проверено {progress.checked} из {progress.total}
        </p>
        <p className={styles.hint}>
          ассортимент зафиксирован при создании — новые товары сюда не попадут
        </p>

        <RootCategoryNav
          categories={navCategories}
          activeCategoryId={categoryId}
          hrefForCategory={(rootCategoryId) => {
            const params = new URLSearchParams();
            params.set("categoryId", String(rootCategoryId));
            if (view !== "all") {
              params.set("view", view);
            }
            return `/inventarization/${inventarizationId}?${params.toString()}`;
          }}
        />

        <InventarizationToolbar
          inventarizationId={inventarizationId.toString()}
          categoryId={categoryId}
          view={view}
          options={jumpOptions}
        />

        <InventarizationItemsList
          inventarizationId={inventarizationId}
          categoryId={categoryId}
          view={view}
          focusItemId={focusItemId}
          canEdit={inventarization.status === "in_progress"}
        />

        <InventarizationComplete
          inventarizationId={inventarizationId.toString()}
          checked={progress.checked}
          total={progress.total}
          completed={inventarization.status === "completed"}
        />
      </div>
    </InventarizationEditorProvider>
  );
}
