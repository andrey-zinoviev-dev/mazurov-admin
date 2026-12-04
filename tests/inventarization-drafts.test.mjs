import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/inventarization-drafts.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const draftModule = { exports: {} };
vm.runInNewContext(compiled, { module: draftModule, exports: draftModule.exports });
const {
  createInventarizationDraftStore: createStore,
  createInventarizationDraftRow: createRow,
  isInventarizationRowDirty: isDirty,
  isValidInventarizationQuantity: validQuantity,
  hasUnsavedInventarizationRows: hasUnsaved,
} = draftModule.exports;
const saved = { actualQty: 3, comment: "Чехол" };
const row = (store, id = "7") => store.getSnapshot().rows[id];

test("blank is unchecked, zero is valid, and malformed quantities are invalid", () => {
  for (const quantity of ["", " ", "-1", "1.5", "1e3", "NaN", "2147483648"]) {
    assert.equal(validQuantity(quantity), false);
  }
  for (const quantity of ["0", "12", "2147483647"]) assert.equal(validQuantity(quantity), true);
  assert.equal(createRow({ actualQty: null, comment: null }).draft.quantity, "");
  assert.equal(createRow({ actualQty: 0, comment: null }).draft.quantity, "0");
});

test("a comment-only draft remains unconfirmed and blocks completion", () => {
  const store = createStore();
  store.edit("7", { actualQty: null, comment: null }, "comment", "Повреждение");
  assert.equal(row(store).draft.quantity, "");
  assert.equal(row(store).saved.actualQty, null);
  assert.equal(isDirty(row(store)), true);
  assert.equal(store.beginCompletion(), false);
});

test("editing either field requires confirmation, and restoring both values removes the changes", () => {
  const store = createStore();
  store.edit("7", saved, "quantity", "5");
  store.edit("7", saved, "comment", "Без чехла");
  assert.equal(isDirty(row(store)), true);
  assert.equal(row(store).saved.actualQty, 3);
  assert.equal(row(store).saved.comment, "Чехол");
  store.edit("7", saved, "quantity", "3");
  assert.equal(isDirty(row(store)), true);
  store.edit("7", saved, "comment", "Чехол");
  assert.equal(isDirty(row(store)), false);
  assert.equal(store.beginCompletion(), true);
});

test("invalid values never count as confirmed even when Number would convert them to the saved value", () => {
  const store = createStore();
  for (const quantity of ["3.0", "3e0", "", " 3 "]) {
    store.edit("7", saved, "quantity", quantity);
    assert.equal(isDirty(row(store)), true);
    assert.equal(store.beginCompletion(), false);
  }
  store.edit("7", saved, "quantity", "03");
  assert.equal(isDirty(row(store)), false);
});

test("a successful confirmation becomes the baseline for subsequent edits", () => {
  const store = createStore();
  store.edit("7", saved, "quantity", "0");
  store.edit("7", saved, "comment", "");
  assert.equal(store.startSaving("7", saved, row(store).draft), true);
  assert.equal(store.beginCompletion(), false);
  store.saved("7", { actualQty: 0, comment: null });
  assert.equal(row(store).draft.quantity, "0");
  assert.equal(row(store).draft.comment, "");
  assert.equal(isDirty(row(store)), false);
  store.edit("7", saved, "quantity", "2");
  assert.equal(row(store).saved.actualQty, 0);
  assert.equal(isDirty(row(store)), true);
});

test("saving one row keeps other row drafts and only locks the saving row", () => {
  const store = createStore();
  store.edit("7", saved, "quantity", "4");
  store.edit("8", saved, "comment", "Черновик соседней строки");
  assert.equal(store.startSaving("7", saved, row(store).draft), true);
  store.edit("7", saved, "quantity", "99");
  assert.equal(row(store).draft.quantity, "4");
  store.edit("8", saved, "comment", "Ещё один черновик");
  store.saved("7", { actualQty: 4, comment: "Чехол" });
  assert.equal(row(store, "8").draft.comment, "Ещё один черновик");
  assert.equal(hasUnsaved(store.getSnapshot().rows), true);
  assert.equal(store.beginCompletion(), false);
});

test("a failed confirmation retains both fields and keeps completion blocked", () => {
  const store = createStore();
  store.edit("7", saved, "quantity", "8");
  store.edit("7", saved, "comment", "Новый комментарий");
  store.startSaving("7", saved, row(store).draft);
  store.failed("7", "Ошибка сохранения");
  assert.equal(row(store).pending, false);
  assert.equal(row(store).draft.quantity, "8");
  assert.equal(row(store).draft.comment, "Новый комментарий");
  assert.equal(row(store).saved.actualQty, 3);
  assert.equal(row(store).error, "Ошибка сохранения");
  assert.equal(store.beginCompletion(), false);
  assert.equal(store.startSaving("7", saved, row(store).draft), true);
  assert.equal(row(store).error, undefined);
});

test("completion locks new edits and saves until its request finishes", () => {
  const store = createStore();
  assert.equal(store.beginCompletion(), true);
  assert.equal(store.beginCompletion(), false);
  store.edit("7", saved, "quantity", "8");
  assert.equal(row(store), undefined);
  assert.equal(store.startSaving("7", saved, { quantity: "8", comment: "" }), false);
  store.endCompletion();
  store.edit("7", saved, "quantity", "8");
  assert.equal(row(store).draft.quantity, "8");
});

test("drafts survive unsubscribing and remounting category or filter views", () => {
  const store = createStore();
  const initialSnapshot = store.getSnapshot();
  let notifications = 0;
  const unsubscribe = store.subscribe(() => notifications++);
  store.edit("7", saved, "comment", "Неподтверждённое изменение");
  unsubscribe();
  assert.equal(notifications, 1);
  assert.notEqual(store.getSnapshot(), initialSnapshot);
  assert.equal(store.getServerSnapshot(), initialSnapshot);
  assert.equal(row(store).draft.comment, "Неподтверждённое изменение");
  assert.equal(store.beginCompletion(), false);
});
