import { EntityRow } from "@/components/EntityRow/EntityRow";
import { EntityRowMedia } from "@/components/EntityRow/EntityRowMedia";
import {
  formatMoney,
  formatOrderDate,
  formatRentalPeriod,
} from "@/lib/order-display";
import { getRecentOrders } from "@/lib/orders-query";
import { OrderRowActions } from "@/components/OrderRowActions";

import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home() {
  const orders = await getRecentOrders();

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Заказы</h1>

      <p className={styles.sectionLabel}>последние заказы</p>

      {orders.length === 0 ? (
        <p className={styles.empty}>пока нет заказов</p>
      ) : (
        <ul className={styles.list}>
          {orders.map((order) => {
            const orderId = order.id.toString();
            const orderDate = formatOrderDate(order.createdAt);
            const bookedDates = formatRentalPeriod(order.days, order.dates);

            return (
              <li key={orderId} className={styles.item}>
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
                    { label: "Срок аренды", value: bookedDates },
                    { label: "Итого", value: formatMoney(order.total) },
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
      )}
    </div>
  );
}
