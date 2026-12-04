"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { formatMoney, getOrderStatusView, ORDER_STATUS_OPTIONS } from "@/lib/order-display";
import {
  getOrderRentalDays,
  ORDER_DELIVERY_OPTIONS,
  rebaseOrderDetailsDraft,
  toOrderDetailsDraft,
  type EditableOrderValues,
  type OrderDetailsPatch,
} from "@/lib/order-editor";
import { saveOrderDetails, saveOrderItems } from "./actions";
import { EntityRow } from "@/components/EntityRow/EntityRow";
import { EntityRowMedia } from "@/components/EntityRow/EntityRowMedia";
import {
  ActionForm,
  FormField,
  formStyles,
  type ActionFormState,
} from "@/components/Form";
import { ProductSearch, type SearchableProduct } from "@/components/ProductSearch";
import Drawer from "@/components/Drawer/Drawer";
import RowActions from "@/components/RowActions/RowActions";
import { ActionMenu, ActionMenuItem } from "@/components/ActionMenu/ActionMenu";
import { Status } from "@/components/Status/Status";
import styles from "./page.module.css";

export type OrderItemView = {
  key: string;
  productId: number;
  productName: string;
  category: string | null;
  quantity: number;
  pricePerDay: string;
  daysCount: number;
  totalPrice: string;
  isDraft?: boolean;
};

type Props = {
  orderId: string;
  orderNumber: number;
  customerUserName?: string | null;
  deliveryAddress: string | null;
  initialOrder: EditableOrderValues;
  initialItems: OrderItemView[];
};

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function OrderEditor({
  orderId,
  orderNumber,
  customerUserName,
  deliveryAddress,
  initialOrder,
  initialItems,
}: Props) {
  const [saved, setSaved] = useState(initialOrder);
  const [draft, setDraft] = useState(() => toOrderDetailsDraft(initialOrder));
  const [totalOverride, setTotalOverride] = useState<string | null>(null);
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [itemsSuccess, setItemsSuccess] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<SearchableProduct | null>(
    null,
  );
  const [quantity, setQuantity] = useState(1);
  const [draftItems, setDraftItems] = useState<OrderItemView[]>([]);
  const [changedQuantities, setChangedQuantities] = useState<Record<string, number>>({});
  const [removedItemIds, setRemovedItemIds] = useState<string[]>([]);
  const [addError, setAddError] = useState<string | null>(null);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [detailsPending, startDetailsTransition] = useTransition();
  const [itemsPending, startItemsTransition] = useTransition();
  const savePending = detailsPending || itemsPending;

  const daysInput = Number(draft.days);
  const detailsDays = Number.isInteger(daysInput) && daysInput > 0 ? daysInput : saved.days;
  const deliveryLabel = ORDER_DELIVERY_OPTIONS.find((option) => option.code === draft.deliveryMethod)?.label
    ?? (draft.deliveryMethod || "Не указан");

  const items = useMemo(
    () => [
      ...initialItems.filter((item) => !removedItemIds.includes(item.key)),
      ...draftItems,
    ].map((item) => {
      const quantity = changedQuantities[item.key] ?? item.quantity;
      const daysCount = item.isDraft || detailsDays !== saved.days ? detailsDays : item.daysCount;
      if (!item.isDraft && quantity === item.quantity && daysCount === item.daysCount) return item;
      return {
        ...item,
        quantity,
        daysCount,
        totalPrice: String(roundMoney(Number(item.pricePerDay) * quantity * daysCount)),
      };
    }),
    [initialItems, draftItems, changedQuantities, removedItemIds, detailsDays, saved.days],
  );

  const itemsTotal = useMemo(() => {
    const itemsTotal = items.reduce(
      (sum, item) => sum + Number(item.totalPrice),
      0,
    );
    const initialItemsTotal = initialItems.reduce(
      (sum, item) => sum + Number(item.totalPrice),
      0,
    );
    return Math.max(0, roundMoney(Number(saved.total) + itemsTotal - initialItemsTotal));
  }, [items, initialItems, saved.total]);

  const detailsTotal = useMemo(() => {
    if (detailsDays === saved.days) return Number(saved.total);
    const savedItemsTotal = initialItems.reduce((sum, item) => sum + Number(item.totalPrice), 0);
    const recalculatedTotal = initialItems.reduce((sum, item) =>
      sum + roundMoney(Number(item.pricePerDay) * item.quantity * detailsDays), 0);
    return Math.max(0, roundMoney(Number(saved.total) + recalculatedTotal - savedItemsTotal));
  }, [detailsDays, saved.days, saved.total, initialItems]);

  const savedDraft = toOrderDetailsDraft(saved);
  const details: OrderDetailsPatch = {};
  if (draft.clientName !== savedDraft.clientName) details.clientName = draft.clientName;
  if (draft.phone !== savedDraft.phone) details.phone = draft.phone;
  if (draft.email !== savedDraft.email) details.email = draft.email;
  if (draft.deliveryMethod !== savedDraft.deliveryMethod) details.deliveryMethod = draft.deliveryMethod;
  if (draft.createdDate !== savedDraft.createdDate) details.createdDate = draft.createdDate;
  if (draft.statusCode !== savedDraft.statusCode) details.statusCode = draft.statusCode;
  if (draft.days !== savedDraft.days) details.days = daysInput;
  if (draft.startDate !== savedDraft.startDate || draft.endDate !== savedDraft.endDate) {
    details.startDate = draft.startDate;
    details.endDate = draft.endDate;
  }
  if (totalOverride !== null && (totalOverride.trim() === "" || Number(totalOverride.replace(",", ".")) !== detailsTotal)) {
    details.total = totalOverride;
  }

  const hasDetailsChanges = Object.keys(details).length > 0;
  const hasItemsChanges =
    draftItems.length > 0 ||
    Object.keys(changedQuantities).length > 0 ||
    removedItemIds.length > 0;

  function clearDetailsFeedback() {
    setDetailsError(null);
    setDetailsSaved(false);
  }

  function clearItemsFeedback() {
    setItemsError(null);
    setItemsSuccess(null);
  }

  function changeDetail(field: keyof typeof draft, value: string) {
    clearDetailsFeedback();
    setDraft((current) => {
      const next = { ...current, [field]: value };
      if (field === "startDate" || field === "endDate") {
        const rentalDays = getOrderRentalDays(next.startDate, next.endDate);
        if (rentalDays !== null) next.days = String(rentalDays);
      }
      return next;
    });
  }

  function resetAddForm() {
    setSelectedProduct(null);
    setQuantity(1);
    setAddError(null);
  }

  function closeAddForm() {
    if (savePending) return;
    setOpen(false);
    resetAddForm();
  }

  function applySavedComposition(nextSaved: EditableOrderValues) {
    setSaved(nextSaved);
    setDraft((current) => rebaseOrderDetailsDraft(saved, current, nextSaved));
    if (details.total === undefined) setTotalOverride(null);
  }

  function resetDetails() {
    setDraft(toOrderDetailsDraft(saved));
    setTotalOverride(null);
    clearDetailsFeedback();
  }

  function resetItems() {
    setDraftItems([]);
    setChangedQuantities({});
    setRemovedItemIds([]);
    setOpen(false);
    resetAddForm();
    clearItemsFeedback();
  }

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savePending) return;
    setAddError(null);
    clearItemsFeedback();

    if (!selectedProduct) {
      setAddError("Выберите товар из поиска");
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      setAddError("Количество от 1 до 99");
      return;
    }

    const draftItem: OrderItemView = {
      key: `draft-${crypto.randomUUID()}`,
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      category: selectedProduct.category,
      quantity,
      pricePerDay: selectedProduct.price,
      daysCount: saved.days,
      totalPrice: String(roundMoney(Number(selectedProduct.price) * quantity * saved.days)),
      isDraft: true,
    };
    setDraftItems((current) => [...current, draftItem]);
    setOpen(false);
    resetAddForm();
  }

  function changeQuantity(item: OrderItemView, quantity: number) {
    if (savePending) return;
    clearItemsFeedback();
    if (item.isDraft) {
      setDraftItems((current) => current.map((draftItem) =>
        draftItem.key === item.key ? { ...draftItem, quantity } : draftItem,
      ));
      return;
    }

    setChangedQuantities((prev) => {
      const next = { ...prev };
      if (initialItems.find((initial) => initial.key === item.key)?.quantity === quantity) {
        delete next[item.key];
      } else {
        next[item.key] = quantity;
      }
      return next;
    });
  }

  function removeItem(item: OrderItemView) {
    if (savePending) return;
    clearItemsFeedback();
    if (item.isDraft) {
      setDraftItems((current) => current.filter((draftItem) => draftItem.key !== item.key));
      return;
    }

    setRemovedItemIds((prev) => [...prev, item.key]);
    setChangedQuantities((prev) => {
      const next = { ...prev };
      delete next[item.key];
      return next;
    });
  }

  function handleSaveDetails(formData: FormData) {
    if (savePending) return;
    clearDetailsFeedback();
    startDetailsTransition(async () => {
      try {
        const result = await saveOrderDetails({}, formData);
        if (result.ok) {
          if (result.order) {
            setSaved(result.order);
            setDraft(toOrderDetailsDraft(result.order));
          }
          setTotalOverride(null);
          setDetailsSaved(true);
          return;
        }
        setDetailsError(result.error ?? "Не удалось сохранить параметры заказа");
      } catch {
        setDetailsError("Не удалось сохранить параметры заказа");
      }
    });
  }

  function handleSaveItems(formData: FormData) {
    if (savePending) return;
    clearItemsFeedback();
    startItemsTransition(async () => {
      try {
        const result = await saveOrderItems({}, formData);
        if (result.ok) {
          if (result.order) applySavedComposition(result.order);
          setDraftItems([]);
          setChangedQuantities({});
          setRemovedItemIds([]);
          setOpen(false);
          resetAddForm();
          setItemsSuccess("Состав заказа сохранён");
          return;
        }
        setItemsError(result.error ?? "Не удалось сохранить состав заказа");
      } catch {
        setItemsError("Не удалось сохранить состав заказа");
      }
    });
  }

  return (
    <div className={styles.page}>
      <div className={styles.summary}>
        <div className={styles.header}>
          <Link href="/" className={styles.backLink}>
            ← все заказы
          </Link>

          <div className={styles.titleRow}>
            <h1>Заказ {orderNumber}</h1>
            <a
              className={styles.pdfLink}
              href={`/orders/${orderId}/estimate.pdf`}
              target="_blank"
              rel="noopener noreferrer"
            >
              скачать смету PDF
            </a>
          </div>
        </div>

        <form action={handleSaveDetails} aria-busy={detailsPending}>
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="orderDetails" value={JSON.stringify(details)} />
          <div className={styles.meta}>
            <FormField label="имя заказчика">
              <input
                className={formStyles.boxedInput}
                name="clientName"
                autoComplete="name"
                maxLength={255}
                placeholder={customerUserName || "Имя заказчика"}
                value={draft.clientName}
                onChange={(event) => changeDetail("clientName", event.target.value)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="телефон">
              <input
                className={formStyles.boxedInput}
                name="phone"
                type="tel"
                autoComplete="tel"
                maxLength={50}
                placeholder="+7…"
                value={draft.phone}
                onChange={(event) => changeDetail("phone", event.target.value)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="email">
              <input
                className={formStyles.boxedInput}
                name="email"
                type="email"
                autoComplete="email"
                maxLength={255}
                placeholder="mail@example.com"
                value={draft.email}
                onChange={(event) => changeDetail("email", event.target.value)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="дата заказа">
              <input
                className={formStyles.boxedInput}
                name="createdDate"
                type="date"
                value={draft.createdDate}
                onChange={(event) => changeDetail("createdDate", event.target.value)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="итого, ₽" hint="пересчитывается при изменении срока и после сохранения товаров; можно указать вручную">
              <input
                className={formStyles.boxedInput}
                name="total"
                type="text"
                inputMode="decimal"
                pattern="[0-9]{1,8}([.,][0-9]{1,2})?"
                value={totalOverride ?? detailsTotal.toFixed(2)}
                onChange={(event) => {
                  setTotalOverride(event.target.value);
                  clearDetailsFeedback();
                }}
                disabled={savePending}
                required
              />
            </FormField>
            <div className={formStyles.field}>
              <span className={formStyles.label}>статус</span>
              <ActionMenu
                label={`Статус заказа: ${getOrderStatusView(draft.statusCode).label}`}
                trigger={<Status {...getOrderStatusView(draft.statusCode)} />}
                triggerVariant="outline"
                menuAlign="start"
                disabled={savePending}
                fullWidth
              >
                {ORDER_STATUS_OPTIONS.map((option) => (
                  <ActionMenuItem
                    key={option.code}
                    selected={option.code === draft.statusCode}
                    onSelect={() => changeDetail("statusCode", option.code)}
                  >
                    <Status {...getOrderStatusView(option.code)} />
                  </ActionMenuItem>
                ))}
              </ActionMenu>
            </div>
            <FormField label="начало аренды">
              <input
                className={formStyles.boxedInput}
                name="startDate"
                type="date"
                value={draft.startDate}
                onChange={(event) => changeDetail("startDate", event.target.value)}
                max={draft.endDate || undefined}
                required={Boolean(draft.endDate)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="окончание аренды">
              <input
                className={formStyles.boxedInput}
                name="endDate"
                type="date"
                value={draft.endDate}
                onChange={(event) => changeDetail("endDate", event.target.value)}
                min={draft.startDate || undefined}
                required={Boolean(draft.startDate)}
                disabled={savePending}
              />
            </FormField>
            <FormField label="срок аренды, дней" hint={draft.startDate || draft.endDate ? "считается по датам, включая первый и последний день" : undefined}>
              <input
                className={formStyles.boxedInput}
                name="days"
                type="number"
                inputMode="numeric"
                min={1}
                max={2_147_483_647}
                step={1}
                value={draft.days}
                onChange={(event) => changeDetail("days", event.target.value)}
                readOnly={Boolean(draft.startDate || draft.endDate)}
                disabled={savePending}
                required
              />
            </FormField>
            <div className={formStyles.field}>
              <span className={formStyles.label}>способ доставки</span>
              <ActionMenu
                label={`Способ доставки: ${deliveryLabel}`}
                trigger={deliveryLabel}
                triggerVariant="outline"
                menuAlign="start"
                disabled={savePending}
                fullWidth
              >
                {ORDER_DELIVERY_OPTIONS.map((option) => (
                  <ActionMenuItem
                    key={option.code}
                    selected={option.code === draft.deliveryMethod}
                    onSelect={() => changeDetail("deliveryMethod", option.code)}
                  >
                    {option.label}
                  </ActionMenuItem>
                ))}
              </ActionMenu>
            </div>
            {deliveryAddress && draft.deliveryMethod !== "pickup" ? (
              <div className={`${formStyles.field} ${styles.deliveryAddress}`}>
                <span className={formStyles.label}>адрес доставки</span>
                <p>{deliveryAddress}</p>
              </div>
            ) : null}
          </div>

          <div className={formStyles.actions}>
            <button type="submit" className={formStyles.submit} disabled={!hasDetailsChanges || savePending}>
              {detailsPending ? "Сохраняю…" : "Сохранить параметры заказа"}
            </button>
            <button type="button" className={formStyles.dismiss} onClick={resetDetails} disabled={!hasDetailsChanges || savePending}>
              Отменить изменения
            </button>
          </div>
          {detailsSaved ? <p className={styles.success} role="status">Параметры заказа сохранены</p> : null}
          {detailsError ? <p className={styles.addError} role="alert">{detailsError}</p> : null}
        </form>
      </div>

      <section className={styles.itemsSection} aria-labelledby="order-items-heading">
        <div className={styles.itemsHeader}>
          <h2 id="order-items-heading" className={styles.itemsTitle}>
            товары
          </h2>
          <button
            type="button"
            className={styles.addButton}
            aria-haspopup="dialog"
            aria-expanded={open}
            disabled={savePending}
            onClick={() => setOpen(true)}
          >
            добавить товар
          </button>
        </div>

        <Drawer
          open={open}
          close={closeAddForm}
          closeDisabled={savePending}
          title={`Добавить товар в заказ ${orderNumber}`}
        >
          <form onSubmit={handleAdd} className={styles.addForm}>
            <ProductSearch
              value={selectedProduct}
              onChange={(product) => {
                setSelectedProduct(product);
                setAddError(null);
              }}
              disabled={savePending}
              mobileFullscreen={false}
            />

            <FormField label="количество">
              <input
                className={formStyles.boxedInput}
                type="number"
                name="quantity"
                inputMode="numeric"
                min={1}
                max={99}
                step={1}
                value={quantity}
                disabled={savePending}
                onChange={(event) => {
                  setQuantity(Number(event.target.value));
                  setAddError(null);
                }}
                required
              />
            </FormField>

            <p className={formStyles.meta}>Изменения применятся после сохранения состава заказа.</p>
            <div className={formStyles.actions}>
              <button type="submit" className={formStyles.submit} disabled={!selectedProduct || savePending}>
                Добавить товар
              </button>
              <button type="button" className={formStyles.dismiss} onClick={closeAddForm} disabled={savePending}>
                Отмена
              </button>
            </div>
          </form>
          {addError ? <p className={styles.addError} role="alert">{addError}</p> : null}
        </Drawer>

        {items.length === 0 ? (
          <p className={styles.empty}>в заказе пока нет товаров</p>
        ) : (
          <ul className={styles.itemsList}>
            {items.map((item) => (
              <li key={item.key} data-draft={item.isDraft ? "true" : undefined}>
                <EntityRow
                  columns={5}
                  cells={[
                    {
                      label: "Товар",
                      gridColumn: "1 / 3",
                      value: (
                        <EntityRowMedia
                          imageUrl={`https://storage.yandexcloud.net/mazurovbucket/${item.productId}.jpg`}
                          title={item.productName}
                          badge={`S/N: ${item.productId}`}
                          subtitle={item.category}
                        />
                      ),
                    },
                    { label: "кол-во", value: item.quantity },
                    {
                      label: "цена / дни",
                      value: `${formatMoney(item.pricePerDay)} / ${item.daysCount}`,
                    },
                    {
                      label: "сумма",
                      value: formatMoney(item.totalPrice),
                    },
                  ]}
                  actions={
                    <RowActions
                      menuLabel={`Действия с товаром «${item.productName}»`}
                      actions={[
                        {
                          label: "Изменить количество",
                          title: "Изменить количество",
                          disabled: savePending,
                          content: (
                            <>
                              <div className={formStyles.summary}>
                                <p className={formStyles.orderName}>{item.productName}</p>
                                <p className={formStyles.meta}>
                                  сейчас: <strong>{item.quantity}</strong>
                                </p>
                              </div>
                              <ActionForm
                                action={(_prev: ActionFormState, formData: FormData) => {
                                  const quantity = Number(formData.get("quantity"));
                                  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
                                    return { error: "Количество от 1 до 99" };
                                  }
                                  changeQuantity(item, quantity);
                                  return { ok: true };
                                }}
                                submitLabel="изменить количество"
                                submitDisabled={savePending}
                                dismissLabel="отмена"
                              >
                                <FormField label="количество" wide>
                                  <input
                                    className={formStyles.input}
                                    name="quantity"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={99}
                                    step={1}
                                    defaultValue={item.quantity}
                                    disabled={savePending}
                                    required
                                    autoFocus
                                  />
                                </FormField>
                              </ActionForm>
                            </>
                          ),
                        },
                        {
                          label: "Удалить товар",
                          title: "Удалить товар",
                          tone: "danger",
                          disabled: savePending,
                          content: (
                            <>
                              <div className={formStyles.summary}>
                                <p className={formStyles.orderName}>{item.productName}</p>
                                <p className={formStyles.meta}>удалить товар из заказа?</p>
                              </div>
                              <ActionForm
                                action={() => {
                                  removeItem(item);
                                  return { ok: true };
                                }}
                                submitLabel="удалить"
                                submitDisabled={savePending}
                                dismissLabel="отмена"
                              >
                                <p className={formStyles.meta}>
                                  Изменения применятся после сохранения состава заказа.
                                </p>
                              </ActionForm>
                            </>
                          ),
                        },
                      ]}
                    />
                  }
                />
              </li>
            ))}
          </ul>
        )}

        <form action={handleSaveItems} className={styles.saveBar} aria-busy={itemsPending}>
          <input type="hidden" name="orderId" value={orderId} />
          <input
            type="hidden"
            name="pendingItems"
            value={JSON.stringify(draftItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
            })))}
          />
          <input
            type="hidden"
            name="updatedItems"
            value={JSON.stringify(
              Object.entries(changedQuantities).map(([itemId, quantity]) => ({
                itemId,
                quantity,
              })),
            )}
          />
          <input
            type="hidden"
            name="removedItemIds"
            value={JSON.stringify(removedItemIds)}
          />
          {hasItemsChanges ? (
            <p className={formStyles.meta}>
              {detailsDays !== saved.days ? "Итого с изменениями состава и срока:" : "Итого после сохранения состава:"}{" "}
              <strong>{formatMoney(itemsTotal)} ₽</strong>
            </p>
          ) : null}
          <div className={formStyles.actions}>
            <button type="submit" className={formStyles.submit} disabled={!hasItemsChanges || savePending}>
              {itemsPending ? "Сохраняю…" : "Сохранить состав заказа"}
            </button>
            <button type="button" className={formStyles.dismiss} onClick={resetItems} disabled={!hasItemsChanges || savePending}>
              Отменить изменения товаров
            </button>
          </div>
          {itemsSuccess ? <p className={styles.success} role="status">{itemsSuccess}</p> : null}
          {itemsError ? <p className={styles.addError} role="alert">{itemsError}</p> : null}
        </form>
      </section>
    </div>
  );
}
