import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/inventarization/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// These fixtures never connect to the application's database.
function setup(options = {}) {
  const item = { id: 7n, inventarizationId: 3n, actualQty: null, comment: "Проверить чехол" };
  const invalidated = [];
  let authenticated = false;
  let reads = 0;
  let writes = 0;
  const modules = {
    "@/lib/auth": {
      async requireAuth() {
        if (options.unauthorized) throw new Error("Authentication required");
        authenticated = true;
      },
    },
    "@/lib/prisma": {
      prisma: {
        inventarizationItem: {
          async findUnique({ where }) {
            assert.equal(authenticated, true);
            reads++;
            if (options.readError) throw new Error("Database unavailable");
            return where.id === item.id ? {
              ...item, inventarization: { status: options.status ?? "in_progress" },
            } : null;
          },
          async update({ where, data }) {
            assert.equal(authenticated, true);
            assert.equal(where.id, item.id);
            if (Object.hasOwn(data, "actualQty") && Object.hasOwn(data, "comment")) {
              assert.equal(where.inventarization.status, "in_progress");
              if (options.completedDuringWrite) throw Object.assign(new Error("Inventory completed"), { code: "P2025" });
            }
            if (options.writeError) throw new Error("Database unavailable");
            writes++;
            Object.assign(item, data);
            return { ...item };
          },
        },
      },
    },
    "next/cache": { revalidatePath: (...args) => invalidated.push(args) },
    "next/navigation": { redirect() { throw new Error("Unexpected redirect"); } },
  };
  const actionModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: actionModule, exports: actionModule.exports,
    require(name) {
      assert.ok(Object.hasOwn(modules, name), `Unexpected dependency: ${name}`);
      return modules[name];
    },
  });
  return {
    confirm(fields = {}) {
      const data = new FormData();
      for (const [key, value] of Object.entries({ itemId: "7", actualQty: "0", comment: "", ...fields })) {
        if (value !== undefined) data.set(key, value);
      }
      return actionModule.exports.confirmInventarizationItem({}, data);
    },
    saveComment(fields = {}) {
      const data = new FormData();
      for (const [key, value] of Object.entries({ itemId: "7", comment: "Проверить чехол", ...fields })) {
        if (value !== undefined) data.set(key, value);
      }
      return actionModule.exports.updateInventarizationItemComment({}, data);
    },
    save(fields = {}) {
      const data = new FormData();
      for (const [key, value] of Object.entries({ itemId: "7", actualQty: "0", ...fields })) {
        if (value !== undefined) data.set(key, value);
      }
      return actionModule.exports.updateInventarizationItemQty({}, data);
    },
    item: () => ({ ...item }), reads: () => reads, writes: () => writes, invalidated,
  };
}

test("quantity changes authenticate before database access", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.save(), /Authentication required/);
  assert.equal(app.reads(), 0);
  assert.equal(app.writes(), 0);
});

test("blank, fractional, negative and out-of-range quantities cannot become a checked zero", async () => {
  for (const actualQty of [undefined, "", "  ", "-1", "1.5", "1e3", "NaN", "2147483648"]) {
    const app = setup();
    assert.ok((await app.save({ actualQty })).error);
    assert.equal(app.reads(), 0);
    assert.equal(app.writes(), 0);
    assert.equal(app.item().actualQty, null);
    assert.equal(app.invalidated.length, 0);
  }
});

test("invalid item IDs are rejected before database access", async () => {
  for (const itemId of [undefined, "", "0", "-1", "1.5"]) {
    const app = setup();
    assert.ok((await app.save({ itemId })).error);
    assert.equal(app.reads(), 0);
    assert.equal(app.writes(), 0);
  }
});

test("zero and positive quantities save only the counted amount and refresh inventory views", async () => {
  for (const actualQty of ["0", "12", "2147483647"]) {
    const app = setup();
    assert.equal((await app.save({ actualQty })).ok, true);
    assert.equal(app.writes(), 1);
    assert.equal(app.item().actualQty, Number(actualQty));
    assert.equal(app.item().comment, "Проверить чехол");
    assert.deepEqual(app.invalidated, [["/inventarization/3"], ["/inventarization"]]);
  }
});

test("completed inventories and deleted positions cannot be changed", async () => {
  const completed = setup({ status: "completed" });
  assert.match((await completed.save()).error, /завершена/);
  assert.equal(completed.writes(), 0);
  const missing = setup();
  assert.match((await missing.save({ itemId: "999" })).error, /не найдена/);
  assert.equal(missing.writes(), 0);
});

test("database failures leave the quantity unchecked and do not refresh pages", async () => {
  for (const options of [{ readError: true }, { writeError: true }]) {
    const app = setup(options);
    assert.ok((await app.save()).error);
    assert.equal(app.item().actualQty, null);
    assert.equal(app.writes(), 0);
    assert.equal(app.invalidated.length, 0);
  }
});

test("comment changes authenticate before database access", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.saveComment(), /Authentication required/);
  assert.equal(app.reads(), 0);
  assert.equal(app.writes(), 0);
});

test("saving a comment trims it and leaves an unchecked quantity unchanged", async () => {
  const app = setup();
  assert.equal((await app.saveComment({ comment: "  Проверить батарею  " })).ok, true);
  assert.equal(app.item().comment, "Проверить батарею");
  assert.equal(app.item().actualQty, null);
  assert.equal(app.writes(), 1);
  assert.deepEqual(app.invalidated, [["/inventarization/3"], ["/inventarization"]]);
});

test("clearing a comment stores null without changing the quantity", async () => {
  const app = setup();
  assert.equal((await app.saveComment({ comment: "  " })).ok, true);
  assert.equal(app.item().comment, null);
  assert.equal(app.item().actualQty, null);
  assert.equal(app.writes(), 1);
});

test("comments on completed inventories and deleted positions cannot be changed", async () => {
  for (const [options, fields] of [[{ status: "completed" }, {}], [{}, { itemId: "999" }]]) {
    const app = setup(options);
    assert.ok((await app.saveComment(fields)).error);
    assert.equal(app.item().comment, "Проверить чехол");
    assert.equal(app.writes(), 0);
    assert.equal(app.invalidated.length, 0);
  }
});

test("a failed comment write keeps the previous text and does not refresh pages", async () => {
  const app = setup({ writeError: true });
  assert.ok((await app.saveComment({ comment: "Новый комментарий" })).error);
  assert.equal(app.item().comment, "Проверить чехол");
  assert.equal(app.writes(), 0);
  assert.equal(app.invalidated.length, 0);
});

test("row confirmation authenticates before reading or writing a position", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.confirm(), /Authentication required/);
  assert.equal(app.reads(), 0);
  assert.equal(app.writes(), 0);
});

test("a comment never permits confirmation without a valid quantity", async () => {
  for (const actualQty of [undefined, "", "  ", "-1", "1.5", "1e3", "NaN", "2147483648"]) {
    const app = setup();
    assert.ok((await app.confirm({ actualQty, comment: "Товар повреждён" })).error);
    assert.equal(app.reads(), 0);
    assert.equal(app.writes(), 0);
    assert.equal(app.item().actualQty, null);
    assert.equal(app.item().comment, "Проверить чехол");
  }
});

test("row confirmation writes quantity and normalized comment together", async () => {
  const app = setup();
  const result = await app.confirm({ actualQty: "12", comment: "  Проверить батарею  " });
  assert.equal(result.ok, true);
  assert.equal(app.writes(), 1);
  assert.equal(app.item().actualQty, 12);
  assert.equal(app.item().comment, "Проверить батарею");
  assert.equal(result.item.actualQty, 12);
  assert.equal(result.item.comment, "Проверить батарею");
  assert.deepEqual(app.invalidated, [["/inventarization/3"], ["/inventarization"]]);
});

test("explicit zero confirms the position with an optional or cleared comment", async () => {
  for (const comment of [undefined, "", "  "]) {
    const app = setup();
    assert.equal((await app.confirm({ actualQty: "0", comment })).ok, true);
    assert.equal(app.item().actualQty, 0);
    assert.equal(app.item().comment, null);
    assert.equal(app.writes(), 1);
  }
});

test("confirmed positions can be edited and confirmed again", async () => {
  const app = setup();
  assert.equal((await app.confirm({ actualQty: "3", comment: "Первый подсчёт" })).ok, true);
  assert.equal((await app.confirm({ actualQty: "5", comment: "Уточнено" })).ok, true);
  assert.equal(app.item().actualQty, 5);
  assert.equal(app.item().comment, "Уточнено");
  assert.equal(app.writes(), 2);
});

test("completed inventories and missing or malformed positions cannot be confirmed", async () => {
  for (const [options, fields] of [
    [{ status: "completed" }, {}], [{}, { itemId: "999" }],
    ...[undefined, "", "0", "-1", "1.5"].map((itemId) => [{}, { itemId }]),
  ]) {
    const app = setup(options);
    assert.ok((await app.confirm(fields)).error);
    assert.equal(app.writes(), 0);
    assert.equal(app.item().actualQty, null);
    assert.equal(app.item().comment, "Проверить чехол");
    assert.equal(app.invalidated.length, 0);
  }
});

test("a failed confirmation cannot save just one field or edit a newly completed inventory", async () => {
  for (const options of [{ readError: true }, { writeError: true }, { completedDuringWrite: true }]) {
    const app = setup(options);
    assert.ok((await app.confirm({ actualQty: "9", comment: "Новый комментарий" })).error);
    assert.equal(app.item().actualQty, null);
    assert.equal(app.item().comment, "Проверить чехол");
    assert.equal(app.writes(), 0);
    assert.equal(app.invalidated.length, 0);
  }
});
