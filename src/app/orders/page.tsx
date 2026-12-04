import { getAllOrders } from "@/lib/orders-query";
import { EntityRow } from "@/components/EntityRow/EntityRow";
import { EntityRowMedia } from "@/components/EntityRow/EntityRowMedia";
import { Status } from "@/components/Status/Status";
import {
  formatDayCount,
  formatMoney,
  formatOrderDate,
  getOrderStatusView,
} from "@/lib/order-display";
import { OrderRowActions } from "@/components/OrderRowActions";
import { OrdersSearch } from "@/components/OrdersSearch";

export default async function Orders() {
  const orders = await getAllOrders();

  return (
    <>
      <h1>Все заказы</h1>
      <OrdersSearch />
      <ul>
        {orders.map((order) => {
          const orderId = order.id.toString();
          const orderDate = formatOrderDate(order.createdAt);
          const status = getOrderStatusView(order.statusCode);

          return (
            <li key={orderId}>
              <EntityRow
                href={`/orders/${orderId}`}
                cells={[
                  {
                    label: "Заказ",
                    value: (
                      <EntityRowMedia
                        title={`Заказ ${order.orderNumber}`}
                        subtitle={orderDate}
                      />
                    ),
                  },
                  {
                    label: "Заказчик",
                    value: (
                      <EntityRowMedia
                        title={order.clientName?.trim() || "—"}
                        subtitle={order.phone?.trim() || undefined}
                      />
                    ),
                  },
                  {
                    label: "Срок аренды",
                    value: (
                      <EntityRowMedia
                        title={formatDayCount(order.days)}
                        subtitle={order.dates?.trim() || undefined}
                      />
                    ),
                  },
                  {
                    label: "Итого",
                    value: formatMoney(order.total),
                  },
                  {
                    label: "Статус",
                    value: (
                      <Status label={status.label} tone={status.tone} />
                    ),
                  },
                ]}
                actions={
                  <OrderRowActions
                    orderId={orderId}
                    orderNumber={order.orderNumber}
                    dates={order.dates}
                    days={order.days}
                    statusCode={order.statusCode}
                  />
                }
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
