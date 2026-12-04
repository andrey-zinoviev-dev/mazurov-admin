"use server";

import { requireAuth } from "@/lib/auth";
import {
  formatMoney,
  formatOrderDate,
  getOrderStatusView,
} from "@/lib/order-display";
import { searchOrdersByQuery } from "@/lib/orders-query";
import type { StatusTone } from "@/lib/status";

export type OrderSearchHit = {
  id: string;
  orderNumber: number;
  statusLabel: string;
  statusTone: StatusTone;
  secondary: string;
  totalLabel: string;
};

export async function searchOrdersAction(query: string): Promise<OrderSearchHit[]> {
  await requireAuth();

  const orders = await searchOrdersByQuery(query);

  return orders.map((order) => {
    const status = getOrderStatusView(order.statusCode);
    return {
      id: order.id.toString(),
      orderNumber: order.orderNumber,
      statusLabel: status.label,
      statusTone: status.tone,
      secondary: [
        order.clientName?.trim() || order.userName?.trim(),
        order.phone?.trim(),
        formatOrderDate(order.createdAt),
      ].filter(Boolean).join(" · "),
      totalLabel: formatMoney(order.total),
    };
  });
}
