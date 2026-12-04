import { notFound } from "next/navigation";
import { resolveOrderStatusCode } from "@/lib/order-display";
import { prisma } from "@/lib/prisma";
import { OrderEditor } from "./OrderEditor";

export const dynamic = "force-dynamic";

type OrderPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OrderPage({ params }: OrderPageProps) {
  const { id } = await params;

  let orderId: bigint;
  try {
    orderId = BigInt(id);
  } catch {
    notFound();
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      OR: [{ hidden: false }, { hidden: null }],
    },
    select: {
      id: true,
      orderNumber: true,
      clientName: true,
      userName: true,
      phone: true,
      email: true,
      deliveryMethod: true,
      deliveryAddress: true,
      status: true,
      statusCode: true,
      dates: true,
      days: true,
      total: true,
      createdAt: true,
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          productId: true,
          productName: true,
          category: true,
          quantity: true,
          pricePerDay: true,
          daysCount: true,
          totalPrice: true,
        },
      },
    },
  });

  if (!order) {
    notFound();
  }

  const days = order.days ?? 1;

  return (
    <OrderEditor
      orderId={order.id.toString()}
      orderNumber={order.orderNumber}
      customerUserName={order.userName?.trim() || null}
      deliveryAddress={order.deliveryAddress?.trim() || null}
      initialOrder={{
        clientName: order.clientName,
        phone: order.phone,
        email: order.email,
        deliveryMethod: order.deliveryMethod,
        createdDate: order.createdAt?.toISOString().slice(0, 10) ?? "",
        dates: order.dates,
        days,
        total: order.total.toFixed(2),
        statusCode: resolveOrderStatusCode(order.statusCode),
      }}
      initialItems={order.items.map((item) => ({
        key: item.id.toString(),
        productId: item.productId,
        productName: item.productName,
        category: item.category,
        quantity: item.quantity,
        pricePerDay: item.pricePerDay.toString(),
        daysCount: item.daysCount ?? days,
        totalPrice: item.totalPrice.toString(),
      }))}
    />
  );
}
