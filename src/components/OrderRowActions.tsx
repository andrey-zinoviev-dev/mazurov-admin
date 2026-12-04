import {
  formatRentalPeriod,
  getOrderStatusView,
  ORDER_STATUS_OPTIONS,
  parseOrderDatesField,
  resolveOrderStatusCode,
} from "@/lib/order-display";
import { ActionForm, FormField, formStyles } from "@/components/Form";
import { AddOrderItemForm } from "@/components/AddOrderItemForm";
import {
  cancelOrder,
  updateOrderDates,
  updateOrderStatus,
} from "@/app/orders/actions";
import RowActions from "@/components/RowActions/RowActions";

type OrderRowActionsProps = {
  orderId: string;
  orderNumber: number;
  dates: string | null;
  days: number | null;
  statusCode: string | null;
};

export function OrderRowActions({
  orderId,
  orderNumber,
  dates,
  days,
  statusCode,
}: OrderRowActionsProps) {
  const bookedDates = formatRentalPeriod(days, dates);
  const parsedDates = parseOrderDatesField(dates);
  const statusView = getOrderStatusView(statusCode);
  const selectableStatus = resolveOrderStatusCode(statusCode);
  const rentalDays = days && days > 0 ? days : 1;

  return (
    <RowActions
      menuLabel="Действия с заказом"
      actions={[
        {
          label: "Изменить дату заказа",
          title: `Изменить даты заказа №${orderNumber}`,
          content: (
            <>
              <div className={formStyles.summary}>
                <p className={formStyles.orderName}>Заказ {orderNumber}</p>
                <p className={formStyles.meta}>
                  сейчас: <strong>{bookedDates}</strong>
                </p>
              </div>
              <ActionForm
                action={updateOrderDates}
                submitLabel="изменить дату"
                pendingLabel="сохраняю…"
                noValidate
              >
                <input type="hidden" name="orderId" value={orderId} />
                <FormField label="дата начала" wide>
                  <input
                    className={formStyles.input}
                    name="startDate"
                    type="date"
                    defaultValue={parsedDates?.start ?? ""}
                    required
                    autoFocus
                  />
                </FormField>
                <FormField label="дата окончания" wide>
                  <input
                    className={formStyles.input}
                    name="endDate"
                    type="date"
                    defaultValue={parsedDates?.end ?? ""}
                    required
                  />
                </FormField>
              </ActionForm>
            </>
          ),
        },
        {
          label: "Изменить статус заказа",
          title: `Изменить статус заказа №${orderNumber}`,
          content: (
            <>
              <div className={formStyles.summary}>
                {/* <p className={formStyles.orderName}>Заказ {orderNumber}</p> */}
                <p className={formStyles.meta}>
                  сейчас: <strong>{statusView.label}</strong>
                </p>
              </div>
              <ActionForm
                action={updateOrderStatus}
                submitLabel="изменить статус"
                pendingLabel="сохраняю…"
              >
                <input type="hidden" name="orderId" value={orderId} />
                <FormField label="статус" wide>
                  <select
                    className={formStyles.select}
                    name="statusCode"
                    defaultValue={selectableStatus}
                    required
                    autoFocus
                  >
                    {ORDER_STATUS_OPTIONS.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </ActionForm>
            </>
          ),
        },
        {
          label: "Добавить товар",
          title: `Добавить товар в заказ №${orderNumber}`,
          content: (
            <>
              <div className={formStyles.summary}>
                <p className={formStyles.orderName}>Заказ {orderNumber}</p>
                <p className={formStyles.meta}>
                  срок аренды: <strong>{rentalDays} дн.</strong>
                </p>
              </div>
              <AddOrderItemForm orderId={orderId} />
            </>
          ),
        },
        {
          label: "Отменить заказ",
          tone: "danger",
          title: `Отменить заказ №${orderNumber}`,
          content: (
            <>
              <div className={formStyles.summary}>
                <p className={formStyles.orderName}>Заказ {orderNumber}</p>
                <p className={formStyles.meta}>отменить этот заказ?</p>
              </div>
              <ActionForm
                action={cancelOrder}
                submitLabel="да"
                pendingLabel="отменяю…"
                dismissLabel="нет"
              >
                <input type="hidden" name="orderId" value={orderId} />
              </ActionForm>
            </>
          ),
        },
      ]}
    />
  );
}
