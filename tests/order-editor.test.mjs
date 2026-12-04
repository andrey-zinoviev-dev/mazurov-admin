import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadModule(path, dependencies) {
  const compiled = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const componentModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: componentModule,
    exports: componentModule.exports,
    FormData,
    crypto: globalThis.crypto,
    require(name) {
      if (name === "react/jsx-runtime") return require(name);
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return componentModule.exports;
}

const orderDisplay = loadModule("../src/lib/order-display.ts", {});
const orderEditor = loadModule("../src/lib/order-editor.ts", { "@/lib/order-display": orderDisplay });
const Drawer = () => null;
const ProductSearch = () => null;
const EntityRow = () => null;
const ActionForm = () => null;
const initialOrder = {
  clientName: "Иван Тестов", phone: "+79001234567", email: "test@example.com",
  deliveryMethod: "pickup",
  createdDate: "2026-03-20", dates: "01.04.2026 - 03.04.2026",
  days: 3, total: "220.00", statusCode: "PENDING",
};
const initialItems = [
  { key: "11", productId: 5, productName: "Камера", category: "Камеры", quantity: 2, pricePerDay: "25", daysCount: 3, totalPrice: "150" },
  { key: "12", productId: 6, productName: "Объектив", category: "Оптика", quantity: 1, pricePerDay: "50", daysCount: 2, totalPrice: "100" },
];
const product = { id: 9, name: "Стойка", category: "Свет", price: "10" };

function nodes(tree, predicate) {
  if (Array.isArray(tree)) return tree.flatMap((child) => nodes(child, predicate));
  if (!tree?.props) return [];
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)];
}

function one(tree, predicate) {
  const found = nodes(tree, predicate);
  assert.equal(found.length, 1);
  return found[0];
}

// Render the editor with stateful hooks and a controlled server response, without a database.
function setup(saveOrderItems, saveOrderDetails = () => assert.fail("Parameters must not save with item changes")) {
  const state = [];
  const transitions = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], (next) => {
        state[index] = typeof next === "function" ? next(state[index]) : next;
      }];
    },
    useMemo: (calculate) => calculate(),
    useTransition() {
      const [pending, setPending] = hooks.useState(false);
      return [pending, (action) => {
        setPending(true);
        transitions.push(Promise.resolve(action()).finally(() => setPending(false)));
      }];
    },
  };
  const { OrderEditor } = loadModule("../src/app/orders/[id]/OrderEditor.tsx", {
    react: hooks,
    "next/link": () => null,
    "@/lib/order-display": orderDisplay,
    "@/lib/order-editor": orderEditor,
    "./actions": { saveOrderItems, saveOrderDetails },
    "@/components/EntityRow/EntityRow": { EntityRow },
    "@/components/EntityRow/EntityRowMedia": { EntityRowMedia: () => null },
    "@/components/Form": { ActionForm, FormField: () => null, formStyles: {} },
    "@/components/ProductSearch": { ProductSearch },
    "@/components/Drawer/Drawer": Drawer,
    "@/components/RowActions/RowActions": () => null,
    "@/components/ActionMenu/ActionMenu": { ActionMenu: () => null, ActionMenuItem: () => null },
    "@/components/Status/Status": { Status: () => null },
    "./page.module.css": {},
  });
  let props = {
    orderId: "1", orderNumber: 123, initialOrder, initialItems,
    customerUserName: "local-dev-user",
    deliveryAddress: null,
  };
  return {
    render(next = {}) {
      props = { ...props, ...next };
      cursor = 0;
      return OrderEditor(props);
    },
    settle: () => Promise.all(transitions),
  };
}

const drawer = (tree) => one(tree, (node) => node.type === Drawer);
const field = (tree, name) => one(tree, (node) => node.type === "input" && node.props.name === name);
const button = (tree, label) => one(tree, (node) => node.type === "button" && node.props.children === label);
const search = (tree) => one(drawer(tree), (node) => node.type === ProductSearch);
const addForm = (tree) => one(drawer(tree), (node) => node.type === "form");
const itemsForm = (tree) => one(tree, (node) => node.type === "form"
  && nodes(node, (child) => child.type === "input" && child.props.name === "pendingItems").length > 0);
const detailsForm = (tree) => one(tree, (node) => node.type === "form"
  && nodes(node, (child) => child.type === "input" && child.props.name === "orderDetails").length > 0);
const deliveryOption = (tree, label) => one(tree, (node) => node.props.children === label && typeof node.props.onSelect === "function");
const deliveryMenu = (tree) => one(tree, (node) => node.props.label?.startsWith("Способ доставки:"));
const rows = (tree) => nodes(tree, (node) => node.type === EntityRow);
const itemAction = (tree, rowIndex, actionIndex) => one(
  rows(tree)[rowIndex].props.actions.props.actions[actionIndex].content,
  (node) => node.type === ActionForm,
);

function formData(form) {
  const data = new FormData();
  for (const input of nodes(form, (node) => node.type === "input" && node.props.type === "hidden")) {
    data.set(input.props.name, input.props.value);
  }
  return data;
}

function changeQuantity(tree, rowIndex, quantity) {
  const data = new FormData();
  data.set("quantity", String(quantity));
  assert.equal(itemAction(tree, rowIndex, 0).props.action({}, data).ok, true);
}

function addDraft(app, quantity = 2) {
  let tree = app.render();
  button(tree, "добавить товар").props.onClick();
  tree = app.render();
  assert.equal(drawer(tree).props.open, true);
  assert.equal(search(tree).props.mobileFullscreen, false);
  search(tree).props.onChange(product);
  field(drawer(tree), "quantity").props.onChange({ target: { value: String(quantity) } });
  tree = app.render();
  let prevented = false;
  addForm(tree).props.onSubmit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  tree = app.render();
  assert.equal(drawer(tree).props.open, false);
  return tree;
}

test("drawer additions, quantity edits and removals stay local until the composition is saved together", async () => {
  const requests = [];
  let complete;
  const app = setup((_previous, data) => {
    requests.push(data);
    return new Promise((resolve) => { complete = resolve; });
  });
  let tree = app.render();
  field(tree, "endDate").props.onChange({ target: { value: "2026-04-05" } });
  field(tree, "total").props.onChange({ target: { value: "999,50" } });
  changeQuantity(tree, 0, 4);
  itemAction(tree, 1, 1).props.action();
  tree = addDraft(app);
  assert.equal(requests.length, 0);
  assert.equal(rows(tree).length, 2);
  assert.equal(rows(tree)[0].props.cells[1].value, 4);
  assert.equal(rows(tree)[1].props.cells[0].value.props.title, product.name);
  changeQuantity(tree, 1, 3);
  tree = app.render();
  assert.equal(rows(tree)[1].props.cells[3].value, orderDisplay.formatMoney("150"));
  assert.equal(button(tree, "Сохранить состав заказа").props.disabled, false);
  itemsForm(tree).props.action(formData(itemsForm(tree)));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].get("orderId"), "1");
  assert.deepEqual(JSON.parse(requests[0].get("pendingItems")), [{ productId: 9, quantity: 3 }]);
  assert.deepEqual(JSON.parse(requests[0].get("updatedItems")), [{ itemId: "11", quantity: 4 }]);
  assert.deepEqual(JSON.parse(requests[0].get("removedItemIds")), ["12"]);
  assert.equal(requests[0].has("orderDetails"), false);

  tree = app.render();
  assert.equal(drawer(tree).props.closeDisabled, true);
  assert.equal(search(tree).props.disabled, true);
  assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, true);
  assert.equal(one(itemsForm(tree), (node) => node.type === "button" && node.props.type === "submit").props.disabled, true);
  itemsForm(tree).props.action(formData(itemsForm(tree)));
  assert.equal(requests.length, 1);

  complete({ ok: true, order: { ...initialOrder, total: "360.00" } });
  await app.settle();
  const addedItem = { key: "13", productId: 9, productName: product.name, category: product.category, quantity: 3, pricePerDay: "10", daysCount: 3, totalPrice: "90" };
  tree = app.render({ initialItems: [{ ...initialItems[0], quantity: 4, totalPrice: "300" }, addedItem] });
  assert.equal(drawer(tree).props.open, false);
  assert.equal(field(tree, "endDate").props.value, "2026-04-05");
  assert.equal(field(tree, "days").props.value, "5");
  assert.equal(field(tree, "total").props.value, "999,50");
  for (const name of ["pendingItems", "updatedItems", "removedItemIds"]) {
    assert.deepEqual(JSON.parse(field(tree, name).props.value), []);
  }
  assert.equal(rows(tree).length, 2, "Server refresh replaces temporary rows without duplicating them");
  assert.equal(nodes(tree, (node) => node.props["data-draft"] === "true").length, 0);
  assert.equal(button(tree, "Сохранить состав заказа").props.disabled, true);

  button(tree, "Отменить изменения").props.onClick();
  tree = app.render();
  assert.equal(field(tree, "total").props.value, "360.00");
  assert.equal(field(tree, "days").props.value, "3");
});

test("removing temporary items and cancelling composition changes never sends a request", () => {
  const app = setup(() => assert.fail("Draft edits must stay local"));
  let tree = app.render();
  field(tree, "createdDate").props.onChange({ target: { value: "2026-03-21" } });
  changeQuantity(tree, 0, 4);
  itemAction(tree, 1, 1).props.action();
  tree = addDraft(app);
  itemAction(tree, 1, 1).props.action();
  tree = app.render();
  assert.deepEqual(JSON.parse(field(tree, "pendingItems").props.value), []);
  assert.deepEqual(JSON.parse(field(tree, "removedItemIds").props.value), ["12"]);
  tree = addDraft(app);
  tree = addDraft(app);
  const temporaryRows = nodes(tree, (node) => node.props["data-draft"] === "true");
  assert.equal(temporaryRows.length, 2);
  assert.notEqual(temporaryRows[0].key, temporaryRows[1].key);
  button(tree, "Отменить изменения товаров").props.onClick();
  tree = app.render();
  assert.equal(rows(tree).length, 2);
  assert.equal(rows(tree)[0].props.cells[1].value, initialItems[0].quantity);
  assert.equal(field(tree, "createdDate").props.value, "2026-03-21");
  assert.equal(field(tree, "total").props.value, "220.00");
  assert.equal(button(tree, "Сохранить состав заказа").props.disabled, true);
  for (const name of ["pendingItems", "updatedItems", "removedItemIds"]) {
    assert.deepEqual(JSON.parse(field(tree, name).props.value), []);
  }
});

test("a failed composition save keeps the complete draft for retry", async () => {
  for (const fail of [
    async () => ({ error: "Товар недоступен" }),
    async () => { throw new Error("Connection lost"); },
  ]) {
    const app = setup(fail);
    let tree = addDraft(app);
    changeQuantity(tree, 0, 4);
    itemAction(tree, 1, 1).props.action();
    tree = app.render();
    const before = [...formData(itemsForm(tree)).entries()];
    itemsForm(tree).props.action(formData(itemsForm(tree)));
    await app.settle();
    tree = app.render();
    assert.deepEqual([...formData(itemsForm(tree)).entries()], before);
    assert.equal(rows(tree).length, 2);
    assert.equal(rows(tree)[0].props.cells[1].value, 4);
    assert.equal(rows(tree)[1].props.cells[0].value.props.title, product.name);
    assert.ok(one(tree, (node) => node.props.role === "alert").props.children);
    assert.equal(field(tree, "total").props.value, "220.00");
    assert.equal(button(tree, "Сохранить состав заказа").props.disabled, false);
  }
});

test("saving rental dates reprices temporary items without saving the composition", async () => {
  const app = setup(
    () => assert.fail("Changing dates must not save temporary items"),
    async () => ({ ok: true, order: { ...initialOrder, dates: "01.04.2026 - 05.04.2026", days: 5, total: "470.00" } }),
  );
  let tree = addDraft(app);
  field(tree, "endDate").props.onChange({ target: { value: "2026-04-05" } });
  tree = app.render();
  detailsForm(tree).props.action(formData(detailsForm(tree)));
  await app.settle();
  tree = app.render({ initialItems: initialItems.map((item) => ({ ...item, daysCount: 5, totalPrice: "250" })) });
  assert.equal(rows(tree).length, 3);
  assert.equal(rows(tree)[2].props.cells[2].value, `${orderDisplay.formatMoney("10")} / 5`);
  assert.equal(rows(tree)[2].props.cells[3].value, orderDisplay.formatMoney("100"));
  assert.equal(field(tree, "total").props.value, "470.00");
  assert.deepEqual(JSON.parse(field(tree, "pendingItems").props.value), [{ productId: 9, quantity: 2 }]);
  assert.equal(button(tree, "Сохранить состав заказа").props.disabled, false);
});

test("rental date and duration previews immediately use the displayed days for every saved item", () => {
  const consistentItems = initialItems.map((item) => ({
    ...item, daysCount: 3, totalPrice: String(Number(item.pricePerDay) * item.quantity * 3),
  }));
  for (const [fieldName, value, days] of [
    ["endDate", "2026-04-04", 4], ["endDate", "2026-04-02", 2], ["endDate", "2026-04-01", 1],
    ["days", "4", 4], ["days", "2", 2], ["days", "1", 1],
  ]) {
    const app = setup(() => assert.fail("Preview changes must stay local"));
    let tree = app.render({
      initialOrder: { ...initialOrder, dates: fieldName === "days" ? null : initialOrder.dates, total: "300.00" },
      initialItems: consistentItems,
    });
    field(tree, fieldName).props.onChange({ target: { value } });
    tree = app.render();
    assert.equal(field(tree, "days").props.value, String(days));
    assert.equal(field(tree, "total").props.value, (100 * days).toFixed(2));
    for (const [index, item] of consistentItems.entries()) {
      assert.equal(rows(tree)[index].props.cells[2].value, `${orderDisplay.formatMoney(item.pricePerDay)} / ${days}`);
      assert.equal(rows(tree)[index].props.cells[3].value,
        orderDisplay.formatMoney(Number(item.pricePerDay) * item.quantity * days));
    }
    button(tree, "Отменить изменения").props.onClick();
    tree = app.render();
    assert.equal(field(tree, "total").props.value, "300.00");
    assert.equal(rows(tree)[0].props.cells[2].value, `${orderDisplay.formatMoney("25")} / 3`);
    assert.equal(rows(tree)[0].props.cells[3].value, orderDisplay.formatMoney("150"));
  }
});

test("rental day edits immediately reprice quantity drafts and new drawer items together", () => {
  const app = setup(() => assert.fail("Preview changes must stay local"));
  let tree = app.render({
    initialOrder: { ...initialOrder, total: "300.00" },
    initialItems: initialItems.map((item) => ({ ...item, daysCount: 3, totalPrice: "150" })),
  });
  field(tree, "endDate").props.onChange({ target: { value: "2026-04-04" } });
  changeQuantity(tree, 0, 3);
  tree = addDraft(app);
  assert.equal(rows(tree)[0].props.cells[3].value, orderDisplay.formatMoney("300"));
  assert.equal(rows(tree)[1].props.cells[3].value, orderDisplay.formatMoney("200"));
  assert.equal(rows(tree)[2].props.cells[2].value, `${orderDisplay.formatMoney("10")} / 4`);
  assert.equal(rows(tree)[2].props.cells[3].value, orderDisplay.formatMoney("80"));
  assert.equal(one(itemsForm(tree), (node) => node.type === "strong").props.children.join(""), `${orderDisplay.formatMoney("580")} ₽`);
  assert.deepEqual(JSON.parse(field(tree, "pendingItems").props.value), [{ productId: 9, quantity: 2 }]);
  assert.deepEqual(JSON.parse(field(tree, "updatedItems").props.value), [{ itemId: "11", quantity: 3 }]);
  assert.equal(formData(itemsForm(tree)).has("orderDetails"), false);
  button(tree, "Отменить изменения").props.onClick();
  tree = app.render();
  assert.equal(rows(tree)[2].props.cells[3].value, orderDisplay.formatMoney("60"));
  assert.equal(one(itemsForm(tree), (node) => node.type === "strong").props.children.join(""), `${orderDisplay.formatMoney("435")} ₽`);
});

test("cancelling customer and delivery edits resets the parameters and keeps item drafts", () => {
  const app = setup(() => assert.fail("Customer edits must stay local"));
  let tree = addDraft(app);
  for (const [name, value] of Object.entries({ clientName: "Анна", phone: "+79019876543", email: "anna@example.com" })) {
    field(tree, name).props.onChange({ target: { value } });
  }
  deliveryOption(tree, "Доставка").props.onSelect();
  tree = app.render();
  assert.deepEqual(JSON.parse(field(tree, "orderDetails").props.value), {
    clientName: "Анна", phone: "+79019876543", email: "anna@example.com", deliveryMethod: "delivery",
  });
  assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, false);
  button(tree, "Отменить изменения").props.onClick();
  tree = app.render();
  for (const name of ["clientName", "phone", "email"]) assert.equal(field(tree, name).props.value, initialOrder[name]);
  assert.equal(deliveryMenu(tree).props.trigger, "Самовывоз");
  assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, true);
  assert.deepEqual(JSON.parse(field(tree, "pendingItems").props.value), [{ productId: 9, quantity: 2 }]);
});

test("customer and delivery edits save together and leave pending composition changes untouched", async () => {
  const requests = [];
  const savedOrder = { ...initialOrder, clientName: "Анна Петрова", phone: "+7 (901) 123-45-67", email: "anna@example.com", deliveryMethod: "delivery" };
  const app = setup(
    () => assert.fail("Saving contacts must not save the composition"),
    async (_previous, data) => {
      requests.push(data);
      return { ok: true, order: savedOrder };
    },
  );
  let tree = addDraft(app);
  for (const [name, value] of Object.entries({ clientName: " Анна Петрова ", phone: savedOrder.phone, email: savedOrder.email })) {
    field(tree, name).props.onChange({ target: { value } });
  }
  deliveryOption(tree, "Доставка").props.onSelect();
  tree = app.render();
  assert.equal(requests.length, 0);
  detailsForm(tree).props.action(formData(detailsForm(tree)));
  tree = app.render();
  assert.equal(requests.length, 1);
  assert.deepEqual([...requests[0].keys()], ["orderId", "orderDetails"]);
  assert.deepEqual(JSON.parse(requests[0].get("orderDetails")), {
    clientName: " Анна Петрова ", phone: savedOrder.phone, email: savedOrder.email, deliveryMethod: "delivery",
  });
  for (const name of ["clientName", "phone", "email"]) assert.equal(field(tree, name).props.disabled, true);
  assert.equal(deliveryMenu(tree).props.disabled, true);
  await app.settle();
  tree = app.render();
  for (const name of ["clientName", "phone", "email"]) assert.equal(field(tree, name).props.value, savedOrder[name]);
  assert.equal(deliveryMenu(tree).props.trigger, "Доставка");
  assert.deepEqual(JSON.parse(field(tree, "orderDetails").props.value), {});
  assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, true);
  assert.equal(rows(tree).length, 3);
  assert.deepEqual(JSON.parse(field(tree, "pendingItems").props.value), [{ productId: 9, quantity: 2 }]);
});

test("saving composition keeps unsaved customer and delivery edits while rebasing their saved values", async () => {
  const app = setup(async () => ({ ok: true, order: { ...initialOrder, total: "280.00" } }));
  let tree = addDraft(app);
  field(tree, "clientName").props.onChange({ target: { value: "Анна" } });
  field(tree, "email").props.onChange({ target: { value: "anna@example.com" } });
  deliveryOption(tree, "Доставка").props.onSelect();
  tree = app.render();
  itemsForm(tree).props.action(formData(itemsForm(tree)));
  await app.settle();
  tree = app.render({ initialItems: [...initialItems, {
    key: "13", productId: 9, productName: product.name, category: product.category,
    quantity: 2, pricePerDay: "10", daysCount: 3, totalPrice: "60",
  }] });
  assert.equal(field(tree, "clientName").props.value, "Анна");
  assert.equal(field(tree, "email").props.value, "anna@example.com");
  assert.deepEqual(JSON.parse(field(tree, "orderDetails").props.value), { clientName: "Анна", email: "anna@example.com", deliveryMethod: "delivery" });
  assert.equal(deliveryMenu(tree).props.trigger, "Доставка");
  assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, false);
  button(tree, "Отменить изменения").props.onClick();
  tree = app.render();
  assert.equal(field(tree, "clientName").props.value, initialOrder.clientName);
  assert.equal(field(tree, "email").props.value, initialOrder.email);
  assert.equal(deliveryMenu(tree).props.trigger, "Самовывоз");
  assert.equal(field(tree, "total").props.value, "280.00");
  assert.equal(rows(tree).length, 3);
});

test("failed customer saves keep the edits available for correction or retry", async () => {
  for (const fail of [async () => ({ error: "Некорректный телефон" }), async () => { throw new Error("Connection lost"); }]) {
    const app = setup(() => assert.fail("Saving contacts must not save the composition"), fail);
    let tree = app.render();
    field(tree, "clientName").props.onChange({ target: { value: "Анна" } });
    tree = app.render();
    detailsForm(tree).props.action(formData(detailsForm(tree)));
    await app.settle();
    tree = app.render();
    assert.equal(field(tree, "clientName").props.value, "Анна");
    assert.ok(one(tree, (node) => node.props.role === "alert").props.children);
    assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, false);
    button(tree, "Отменить изменения").props.onClick();
    assert.equal(field(app.render(), "clientName").props.value, initialOrder.clientName);
  }
});

test("legacy delivery labels display without marking an unchanged order as dirty", () => {
  for (const [deliveryMethod, label] of [
    ["self", "Самовывоз"], ["Самовывоз", "Самовывоз"], ["DELIVERY", "Доставка"],
    ["доставка", "Доставка"], ["courier", "courier"], [null, "Не указан"],
  ]) {
    const app = setup(() => assert.fail("Displaying a delivery method must not save"));
    let tree = app.render({ initialOrder: { ...initialOrder, deliveryMethod } });
    assert.equal(deliveryMenu(tree).props.trigger, label);
    assert.equal(button(tree, "Сохранить параметры заказа").props.disabled, true);
    assert.deepEqual(JSON.parse(field(tree, "orderDetails").props.value), {});
    if (label !== "Доставка") {
      deliveryOption(tree, "Доставка").props.onSelect();
      tree = app.render();
      assert.deepEqual(JSON.parse(field(tree, "orderDetails").props.value), { deliveryMethod: "delivery" });
    }
  }
});
