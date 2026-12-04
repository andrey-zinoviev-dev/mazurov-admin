import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/orders/[id]/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadLibrary(path, dependencies = {}) {
  const librarySource = readFileSync(new URL(path, import.meta.url), "utf8");
  const libraryCompiled = ts.transpileModule(librarySource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const libraryModule = { exports: {} };
  vm.runInNewContext(libraryCompiled, {
    module: libraryModule,
    exports: libraryModule.exports,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected library dependency: ${name}`);
      return dependencies[name];
    },
  });
  return libraryModule.exports;
}

const orderDisplay = loadLibrary("../src/lib/order-display.ts");
const orderEditor = loadLibrary("../src/lib/order-editor.ts", { "@/lib/order-display": orderDisplay });

const seed = {
  id: 1n,
  clientName: "Иван Тестов",
  phone: "+79001234567",
  email: "test@example.com",
  deliveryMethod: "pickup",
  deliveryAddress: null,
  days: 3,
  dates: "01.04.2026 - 03.04.2026",
  createdAt: new Date("2026-03-20T15:24:30.000Z"),
  status: "PENDING",
  statusCode: "PENDING",
  total: "250.00",
  subtotal: "250.00",
  hidden: false,
  items: [
    { id: 11n, orderId: 1n, productId: 5, quantity: 2, pricePerDay: "25.00", daysCount: 3, totalPrice: "150.00" },
    { id: 12n, orderId: 1n, productId: 5, quantity: 1, pricePerDay: "50.00", daysCount: 2, totalPrice: "100.00" },
  ],
};

// Exercise the action without connecting to the application's database.
function setup(options = {}) {
  let order = structuredClone(options.order ?? seed);
  const invalidated = [];
  let history = [];
  let authenticated = false;
  let transactions = 0;
  const tx = {
    order: {
      async findFirst({ where }) {
        assert.equal(authenticated, true);
        assert.ok(where.OR.some((condition) => condition.hidden === false));
        return order.id === where.id && order.hidden !== true ? structuredClone(order) : null;
      },
      async update({ where, data }) {
        assert.equal(where.id, order.id);
        if (options.failUpdate) throw new Error("Database unavailable");
        Object.assign(order, data);
      },
    },
    product: {
      async findMany({ where }) {
        assert.equal(where.isActive, true);
        return (options.products ?? []).filter((product) => where.id.in.includes(product.id));
      },
    },
    orderItem: {
      async createMany({ data }) {
        for (const row of data) order.items.push({ id: 100n + BigInt(order.items.length), ...row });
      },
      async update({ where, data }) {
        const row = order.items.find((item) => item.id === where.id && item.orderId === where.orderId);
        assert.ok(row, "Updates must be scoped to the selected order");
        Object.assign(row, data);
      },
      async deleteMany({ where }) {
        assert.equal(where.orderId, order.id);
        order.items = order.items.filter((item) => !where.id.in.includes(item.id));
      },
    },
    orderStatusHistory: {
      async create({ data }) {
        if (options.failHistory) throw new Error("History unavailable");
        history.push(structuredClone(data));
      },
    },
  };
  const modules = {
    "@/lib/order-display": orderDisplay,
    "@/lib/order-editor": orderEditor,
    "@/lib/auth": {
      async requireAuth() {
        if (options.unauthorized) throw new Error("Authentication required");
        authenticated = true;
      },
    },
    "@/lib/prisma": {
      prisma: {
        async $transaction(operation, config) {
          assert.equal(authenticated, true);
          assert.equal(config.isolationLevel, "Serializable");
          transactions++;
          const before = structuredClone(order);
          const historyBefore = structuredClone(history);
          try {
            return await operation(tx);
          } catch (error) {
            order = before;
            history = historyBefore;
            throw error;
          }
        },
      },
    },
    "next/cache": { revalidatePath: (path) => invalidated.push(path) },
  };
  const actionModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: actionModule,
    exports: actionModule.exports,
    require(name) {
      assert.ok(Object.hasOwn(modules, name), `Unexpected dependency: ${name}`);
      return modules[name];
    },
  });

  function submit(action, fields = {}) {
    const data = new FormData();
    const values = { orderId: "1", pendingItems: "[]", ...fields };
    for (const [key, value] of Object.entries(values)) {
      data.set(key, typeof value === "string" ? value : JSON.stringify(value));
    }
    return actionModule.exports[action]({}, data);
  }

  return {
    save: (fields) => submit("saveOrderItems", fields),
    saveDetails: (fields) => submit("saveOrderDetails", fields),
    order: () => structuredClone(order),
    history: () => structuredClone(history),
    invalidated,
    transactions: () => transactions,
  };
}

test("saving authenticates before accessing the database", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.save({ removedItemIds: ["11"] }), /Authentication required/);
  await assert.rejects(app.saveDetails({ orderDetails: { statusCode: "CONFIRMED" } }), /Authentication required/);
  assert.equal(app.transactions(), 0);
});

test("quantity changes use the saved price and rental days for the selected row", async () => {
  const app = setup();
  assert.equal((await app.save({ updatedItems: [{ itemId: "11", quantity: 4 }] })).ok, true);
  assert.equal(app.order().items[0].quantity, 4);
  assert.equal(app.order().items[0].totalPrice, 300);
  assert.deepEqual(app.order().items[1], seed.items[1]);
  assert.equal(app.order().total, 400);
  assert.equal(app.order().subtotal, 400);
  assert.deepEqual(app.invalidated, ["/orders/1", "/", "/orders"]);
});

test("removing the final positions leaves an empty order with a zero total", async () => {
  const app = setup({ order: { ...seed, total: "225.00" } });
  assert.equal((await app.save({ removedItemIds: ["11", "12"] })).ok, true);
  assert.deepEqual(app.order().items, []);
  assert.equal(app.order().total, 0);
  assert.equal(app.order().subtotal, 0);
});

test("additions, quantity changes and deletions are saved together", async () => {
  const app = setup({ products: [{ id: 9, name: "Стойка", price: "10.00", category: { name: "Свет" } }] });
  assert.equal((await app.save({
    pendingItems: [{ productId: 9, quantity: 2 }],
    updatedItems: [{ itemId: "11", quantity: 3 }],
    removedItemIds: ["12"],
  })).ok, true);
  assert.equal(app.transactions(), 1);
  assert.deepEqual(app.order().items.map((item) => item.productId), [5, 9]);
  assert.equal(app.order().items[0].totalPrice, 225);
  assert.equal(app.order().items[1].totalPrice, 60);
  assert.equal(app.order().total, 285);
  assert.equal(app.order().subtotal, 285);
});

test("saving additions preserves the total adjustment and uses the saved rental days", async () => {
  const app = setup({
    order: { ...seed, total: "220.00" },
    products: [{ id: 9, name: "Стойка", price: "10.00", category: { name: "Свет" } }],
  });
  const result = await app.save({ pendingItems: [{ productId: 9, quantity: 2 }] });
  assert.equal(result.ok, true);
  assert.deepEqual(app.order().items.slice(0, 2), seed.items);
  assert.equal(app.order().items[2].daysCount, 3);
  assert.equal(app.order().items[2].totalPrice, 60);
  assert.equal(app.order().total, 280);
  assert.equal(app.order().subtotal, 310);
  assert.equal(result.order.total, "280.00");
  assert.equal(app.transactions(), 1);
});

test("invalid quantities, IDs, duplicate changes and malformed payloads do not write", async () => {
  for (const fields of [
    {},
    ...[0, -1, 1.5, 100, "2", null].map((quantity) => ({ updatedItems: [{ itemId: "11", quantity }] })),
    ...["", "0", "-1", "11.5", "011", 11, null].map((itemId) => ({ removedItemIds: [itemId] })),
    { updatedItems: "{" },
    { updatedItems: {} },
    { removedItemIds: "null" },
    { removedItemIds: ["11", "11"] },
    { updatedItems: [{ itemId: "11", quantity: 2 }, { itemId: "11", quantity: 3 }] },
    { updatedItems: [{ itemId: "11", quantity: 2 }], removedItemIds: ["11"] },
  ]) {
    const app = setup();
    assert.ok((await app.save(fields)).error, JSON.stringify(fields));
    assert.deepEqual(app.order(), seed);
    assert.equal(app.transactions(), 0);
    assert.equal(app.invalidated.length, 0);
  }
});

test("positions from another order and stale positions cannot be changed or removed", async () => {
  for (const fields of [
    { updatedItems: [{ itemId: "99", quantity: 2 }] },
    { removedItemIds: ["11", "99"] },
    { orderId: "2", removedItemIds: ["11"] },
  ]) {
    const app = setup();
    assert.ok((await app.save(fields)).error);
    assert.deepEqual(app.order(), seed);
    assert.equal(app.invalidated.length, 0);
  }
  const hidden = setup({ order: { ...seed, hidden: true } });
  assert.ok((await hidden.save({ removedItemIds: ["11"] })).error);
});

test("a failed transaction rolls back every change and returns an error", async () => {
  const app = setup({ failUpdate: true });
  assert.ok((await app.save({
    updatedItems: [{ itemId: "11", quantity: 3 }],
    removedItemIds: ["12"],
  })).error);
  assert.deepEqual(app.order(), seed);
  assert.equal(app.invalidated.length, 0);
});

test("header-only changes save the order date, manual total and status with history", async () => {
  const app = setup();
  const result = await app.saveDetails({ orderDetails: {
    createdDate: "2026-03-21", total: "229,50", statusCode: "CONFIRMED",
  } });
  assert.equal(result.ok, true);
  assert.equal(app.order().createdAt.toISOString(), "2026-03-21T15:24:30.000Z");
  assert.equal(app.order().total, 229.5);
  assert.equal(app.order().subtotal, seed.subtotal);
  assert.equal(app.order().status, "CONFIRMED");
  assert.equal(app.order().statusCode, "CONFIRMED");
  assert.deepEqual(app.order().items, seed.items);
  assert.deepEqual(app.history(), [{ orderId: 1n, status: "CONFIRMED", comment: "Статус изменён в админке" }]);
  assert.equal(result.order.total, "229.50");
  assert.equal(result.order.createdDate, "2026-03-21");
  assert.equal(app.transactions(), 1);
  assert.deepEqual(app.invalidated, ["/orders/1", "/", "/orders"]);
});

test("customer changes trim contact fields and preserve every other order value", async () => {
  const app = setup();
  const result = await app.saveDetails({ orderDetails: {
    clientName: "  Анна Петрова  ", phone: "  +7 (901) 123-45-67  ", email: "  anna@example.com  ",
  } });
  assert.equal(result.ok, true);
  assert.deepEqual(app.order(), {
    ...seed, total: Number(seed.total), clientName: "Анна Петрова", phone: "+7 (901) 123-45-67", email: "anna@example.com",
  });
  assert.equal(result.order.clientName, "Анна Петрова");
  assert.equal(result.order.phone, "+7 (901) 123-45-67");
  assert.equal(result.order.email, "anna@example.com");
  assert.deepEqual(app.history(), []);
  assert.deepEqual(app.invalidated, ["/orders/1", "/", "/orders"]);
});

test("partial customer edits preserve other contacts and empty inputs clear them", async () => {
  const app = setup();
  assert.equal((await app.saveDetails({ orderDetails: { phone: "+79019876543" } })).ok, true);
  assert.equal(app.order().clientName, seed.clientName);
  assert.equal(app.order().email, seed.email);
  const result = await app.saveDetails({ orderDetails: { clientName: " ", phone: "", email: "  " } });
  assert.equal(result.ok, true);
  assert.deepEqual(app.order(), { ...seed, total: Number(seed.total), clientName: null, phone: null, email: null });
  assert.equal(result.order.clientName, null);
  assert.equal(result.order.phone, null);
  assert.equal(result.order.email, null);
});

test("delivery method changes save independently and preserve contacts, address and prices", async () => {
  const original = { ...seed, deliveryAddress: "Москва, Тестовая улица, 1" };
  const app = setup({ order: original });
  for (const deliveryMethod of ["delivery", "pickup"]) {
    const result = await app.saveDetails({ orderDetails: { deliveryMethod } });
    assert.equal(result.ok, true);
    assert.equal(result.order.deliveryMethod, deliveryMethod);
    assert.deepEqual(app.order(), { ...original, total: Number(seed.total), deliveryMethod });
  }
  assert.deepEqual(app.history(), []);
  assert.equal(app.transactions(), 2);
});

test("invalid delivery methods are rejected before accessing the database", async () => {
  for (const deliveryMethod of [null, "", "courier", "Самовывоз", 1, [], {}]) {
    const app = setup();
    assert.ok((await app.saveDetails({ orderDetails: { deliveryMethod } })).error);
    assert.deepEqual(app.order(), seed);
    assert.equal(app.transactions(), 0);
    assert.deepEqual(app.invalidated, []);
  }
});

test("invalid customer values are rejected before accessing the database", async () => {
  for (const orderDetails of [
    { clientName: null }, { clientName: 123 }, { clientName: "я".repeat(256) },
    { phone: null }, { phone: 79001234567 }, { phone: "1".repeat(51) },
    { phone: "нет телефона" }, { phone: "+" }, { phone: "123+456" },
    { email: null }, { email: 123 }, { email: "a".repeat(256) },
    { email: "invalid" }, { email: "a@@example.com" }, { email: "a b@example.com" },
  ]) {
    const app = setup();
    assert.ok((await app.saveDetails({ orderDetails })).error, JSON.stringify(orderDetails));
    assert.deepEqual(app.order(), seed);
    assert.equal(app.transactions(), 0);
    assert.deepEqual(app.invalidated, []);
  }
});

test("status-only changes preserve dates, item prices and existing discounts", async () => {
  const app = setup({ order: { ...seed, total: "220.00" } });
  assert.equal((await app.saveDetails({ orderDetails: { statusCode: "COMPLETED" } })).ok, true);
  assert.equal(app.order().total, 220);
  assert.equal(app.order().subtotal, seed.subtotal);
  assert.equal(app.order().dates, seed.dates);
  assert.equal(app.order().days, seed.days);
  assert.deepEqual(app.order().items, seed.items);
  const same = setup();
  assert.equal((await same.saveDetails({ orderDetails: { statusCode: "PENDING" } })).ok, true);
  assert.deepEqual(same.history(), []);
});

test("changing rental dates recalculates every retained item and preserves the total adjustment", async () => {
  const app = setup({ order: { ...seed, total: "220.00" } });
  const result = await app.saveDetails({ orderDetails: {
    startDate: "2026-04-01", endDate: "2026-04-04", days: 99,
  } });
  assert.equal(result.ok, true);
  assert.equal(app.order().dates, "01.04.2026 - 04.04.2026");
  assert.equal(app.order().days, 4, "The server derives the duration from the dates");
  assert.deepEqual(app.order().items.map((item) => item.daysCount), [4, 4]);
  assert.deepEqual(app.order().items.map((item) => item.totalPrice), [200, 200]);
  assert.equal(app.order().subtotal, 400);
  assert.equal(app.order().total, 370);
  assert.equal(result.order.days, 4);
  assert.equal(result.order.total, "370.00");
});

test("parameters and composition save independently and use the persisted rental duration", async () => {
  const app = setup({ products: [{ id: 9, name: "Стойка", price: "10.00", category: { name: "Свет" } }] });
  assert.equal((await app.saveDetails({
    orderDetails: { startDate: "2026-04-01", endDate: "2026-04-05", statusCode: "IN_PROGRESS", total: "450.25" },
    pendingItems: [{ productId: 9, quantity: 2 }],
    updatedItems: [{ itemId: "11", quantity: 3 }],
    removedItemIds: ["12"],
  })).ok, true);
  assert.equal(app.transactions(), 1);
  assert.deepEqual(app.order().items.map((item) => item.quantity), [2, 1]);
  assert.deepEqual(app.order().items.map((item) => item.totalPrice), [250, 250]);
  assert.equal(app.order().subtotal, 500);
  assert.equal(app.order().total, 450.25);

  assert.equal((await app.save({
    orderDetails: { days: 99, statusCode: "CANCELLED", total: "999.00" },
    pendingItems: [{ productId: 9, quantity: 2 }],
    updatedItems: [{ itemId: "11", quantity: 3 }],
    removedItemIds: ["12"],
  })).ok, true);
  assert.equal(app.transactions(), 2);
  assert.deepEqual(app.order().items.map((item) => item.totalPrice), [375, 100]);
  assert.deepEqual(app.order().items.map((item) => item.daysCount), [5, 5]);
  assert.equal(app.order().subtotal, 475);
  assert.equal(app.order().total, 425.25);
  assert.equal(app.order().days, 5);
  assert.equal(app.order().statusCode, "IN_PROGRESS");
  assert.equal(app.history().length, 1);
});

test("orders without a date range can change their duration and keep legacy date text", async () => {
  const app = setup({ order: { ...seed, dates: "по договорённости" } });
  assert.equal((await app.saveDetails({ orderDetails: { days: 2 } })).ok, true);
  assert.equal(app.order().dates, "по договорённости");
  assert.equal(app.order().days, 2);
  assert.deepEqual(app.order().items.map((item) => item.totalPrice), [100, 100]);
  assert.equal(app.order().total, 200);
});

test("date fields handle a single rental day, leap years, clearing and missing creation dates", async () => {
  for (const [startDate, endDate, days] of [
    ["2026-04-01", "2026-04-01", 1],
    ["2028-02-28", "2028-03-01", 3],
    ["2026-12-31", "2027-01-01", 2],
  ]) {
    const app = setup();
    assert.equal((await app.saveDetails({ orderDetails: { startDate, endDate } })).ok, true);
    assert.equal(app.order().days, days);
  }
  const cleared = setup();
  assert.equal((await cleared.saveDetails({ orderDetails: { createdDate: "", startDate: "", endDate: "", days: 2 } })).ok, true);
  assert.equal(cleared.order().createdAt, null);
  assert.equal(cleared.order().dates, null);
  assert.equal(cleared.order().days, 2);
  const missingDate = setup({ order: { ...seed, createdAt: null } });
  assert.equal((await missingDate.saveDetails({ orderDetails: { createdDate: "2026-04-02" } })).ok, true);
  assert.equal(missingDate.order().createdAt.toISOString(), "2026-04-02T00:00:00.000Z");
});

test("invalid header fields and amount overflow never write", async () => {
  for (const orderDetails of [
    "{", "[]", "null", { unknown: "value" },
    ...["2026-02-30", "2026-13-01", "2026-2-01", "0000-01-01", null].map((createdDate) => ({ createdDate })),
    { startDate: "2026-04-02", endDate: "2026-04-01" },
    { startDate: "2026-04-01", endDate: "" },
    { endDate: "2026-04-01" },
    { startDate: "2026-02-29", endDate: "2026-03-01" },
    ...[0, -1, 1.5, "2", null, 2_147_483_648].map((days) => ({ days })),
    ...["", "-1", "1.001", "100000000", "NaN", "1e3", null, 123].map((total) => ({ total })),
    ...["UNKNOWN", "completed", null].map((statusCode) => ({ statusCode })),
  ]) {
    const app = setup();
    assert.ok((await app.saveDetails({ orderDetails })).error, JSON.stringify(orderDetails));
    assert.deepEqual(app.order(), seed);
    assert.deepEqual(app.history(), []);
    assert.equal(app.transactions(), 0);
    assert.equal(app.invalidated.length, 0);
  }
  const overflow = setup({ order: { ...seed, dates: null } });
  assert.ok((await overflow.saveDetails({ orderDetails: { days: 2_147_483_647 } })).error);
  assert.deepEqual(overflow.order(), { ...seed, dates: null });
  assert.equal(overflow.invalidated.length, 0);
  const inconsistentDates = setup();
  assert.ok((await inconsistentDates.saveDetails({ orderDetails: { days: 2 } })).error);
  assert.deepEqual(inconsistentDates.order(), seed);
});

test("failure to write status history rolls back parameters and repriced items together", async () => {
  const app = setup({ failHistory: true });
  assert.ok((await app.saveDetails({
    orderDetails: { clientName: "Новое имя", statusCode: "CONFIRMED", startDate: "2026-04-01", endDate: "2026-04-04" },
    updatedItems: [{ itemId: "11", quantity: 3 }],
    removedItemIds: ["12"],
  })).error);
  assert.deepEqual(app.order(), seed);
  assert.deepEqual(app.history(), []);
  assert.equal(app.invalidated.length, 0);
});

test("each action ignores invalid fields belonging to the other block", async () => {
  const parameters = setup();
  assert.equal((await parameters.saveDetails({
    orderDetails: { statusCode: "CONFIRMED" },
    pendingItems: "{", updatedItems: "invalid", removedItemIds: ["11", "11"],
  })).ok, true);
  assert.deepEqual(parameters.order().items, seed.items);

  const composition = setup();
  assert.equal((await composition.save({
    orderDetails: "{", updatedItems: [{ itemId: "11", quantity: 3 }],
  })).ok, true);
  assert.equal(composition.order().statusCode, seed.statusCode);
  assert.equal(composition.order().days, seed.days);
  assert.equal(composition.order().dates, seed.dates);
  assert.equal(composition.order().createdAt.toISOString(), seed.createdAt.toISOString());
  assert.deepEqual(composition.history(), []);
});

test("a save cannot persist changes from the other block when its own block is unchanged", async () => {
  for (const [action, fields] of [
    ["save", { orderDetails: { statusCode: "CANCELLED" } }],
    ["saveDetails", { removedItemIds: ["11"] }],
  ]) {
    const app = setup();
    assert.ok((await app[action](fields)).error);
    assert.deepEqual(app.order(), seed);
    assert.equal(app.transactions(), 0);
  }
});

test("saving composition preserves draft parameters while updating their saved baseline", () => {
  const previous = {
    clientName: seed.clientName, phone: seed.phone, email: seed.email,
    deliveryMethod: seed.deliveryMethod,
    createdDate: "2026-03-20", dates: seed.dates, days: 3, total: "250.00", statusCode: "PENDING",
  };
  const draft = {
    ...orderEditor.toOrderDetailsDraft(previous),
    clientName: "Анна Петрова", phone: "+79019876543", email: "anna@example.com",
    deliveryMethod: "delivery",
    createdDate: "2026-03-21", endDate: "2026-04-05", days: "5", statusCode: "CONFIRMED",
  };
  const saved = { ...previous, total: "400.00" };
  assert.deepEqual({ ...orderEditor.rebaseOrderDetailsDraft(previous, draft, saved) }, draft);
  assert.equal(saved.total, "400.00");

  const unchanged = orderEditor.toOrderDetailsDraft(previous);
  const latest = { ...saved, statusCode: "IN_PROGRESS", deliveryMethod: "delivery" };
  assert.deepEqual(
    { ...orderEditor.rebaseOrderDetailsDraft(previous, unchanged, latest) },
    { ...orderEditor.toOrderDetailsDraft(latest) },
  );
});
