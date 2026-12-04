import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/equipment/categories/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function category(id, name, parentId = null, extra = {}) {
  return { id, name, parentId, slug: `category-${id}`, sortOrder: 0, ...extra };
}

// Actions run against an isolated transactional fixture; the project's database is never loaded.
function setup(seed = [], options = {}) {
  let rows = structuredClone(seed);
  const invalidated = [];
  let transactions = 0;
  let authenticated = false;
  let conflicts = options.conflicts ?? 0;

  const matches = (row, where) => (!Object.hasOwn(where, "parentId") || row.parentId === where.parentId)
    && (where.id == null || (typeof where.id === "number" ? row.id === where.id : row.id !== where.id.not));
  const tx = {
    category: {
      async findUnique({ where }) {
        const row = rows.find((item) => item.id === where.id);
        return row ? {
          ...row,
          _count: {
            products: options.products?.[row.id] ?? 0,
            children: rows.filter((item) => item.parentId === row.id).length,
          },
        } : null;
      },
      async findMany({ where }) {
        return rows.filter((row) => matches(row, where)).map((row) => ({ ...row }));
      },
      async create({ data }) {
        const created = { id: Math.max(0, ...rows.map((row) => row.id)) + 1, ...data };
        rows.push(created);
        return created;
      },
      async update({ where, data }) {
        const row = rows.find((item) => item.id === where.id);
        if (!row) throw Object.assign(new Error("Missing record"), { code: "P2025" });
        Object.assign(row, data);
        return row;
      },
      async delete({ where }) {
        if (options.deleteError) throw Object.assign(new Error("Foreign key constraint"), { code: options.deleteError });
        const index = rows.findIndex((row) => row.id === where.id);
        if (index === -1) throw Object.assign(new Error("Missing record"), { code: "P2025" });
        return rows.splice(index, 1)[0];
      },
    },
  };
  const modules = {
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
          const before = structuredClone(rows);
          try {
            const result = await operation(tx);
            if (conflicts-- > 0) throw Object.assign(new Error("Write conflict"), { code: "P2034" });
            return result;
          } catch (error) {
            rows = before;
            throw error;
          }
        },
      },
    },
    "next/cache": { revalidatePath: (...args) => invalidated.push(args) },
    "next/navigation": {
      redirect(path) { throw Object.assign(new Error("Redirect"), { redirectTo: path }); },
    },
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
  return {
    call(action, fields) {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) data.set(key, String(value));
      return actionModule.exports[action]({}, data);
    },
    rows: () => structuredClone(rows),
    invalidated,
    transactions: () => transactions,
  };
}

test("every mutation authenticates before reading or writing categories", async () => {
  for (const action of ["createCategory", "createSubcategory", "updateCategory", "deleteCategory"]) {
    const app = setup([], { unauthorized: true });
    await assert.rejects(app.call(action, {}), /Authentication required/);
    assert.equal(app.transactions(), 0);
  }
});

test("invalid names and parent IDs are rejected before database access", async () => {
  for (const action of ["createCategory", "createSubcategory"]) {
    for (const fields of [{ name: "   " }, { name: "a".repeat(256) }, { name: "Камеры", parentId: "1.5" }, { name: "Камеры", parentId: "4294967296" }]) {
      const app = setup();
      assert.ok((await app.call(action, fields)).error);
      assert.equal(app.transactions(), 0);
    }
  }
});

test("creating a root generates its slug and appends it to the existing order", async () => {
  const app = setup([category(1, "Звук", null, { sortOrder: 7 })]);
  await assert.rejects(app.call("createCategory", { name: "  Камеры и трансляция  ", parentId: "" }),
    (error) => error.redirectTo === "/equipment/categories");
  assert.equal(app.rows()[1].name, "Камеры и трансляция");
  assert.equal(app.rows()[1].slug, "kamery-i-translyatsiya");
  assert.equal(app.rows()[1].sortOrder, 8);
  assert.equal(app.rows()[1].parentId, null);
  assert.ok(app.invalidated.some(([path]) => path === "/equipment/categories"));
});

test("creating a child requires an existing root", async () => {
  const seed = [category(1, "Свет"), category(2, "Стойки", 1)];
  for (const parentId of ["999", "2"]) {
    const app = setup(seed);
    assert.ok((await app.call("createCategory", { name: "Новая", parentId })).error);
    assert.deepEqual(app.rows(), seed);
    assert.equal(app.invalidated.length, 0);
  }
  const app = setup(seed);
  await assert.rejects(app.call("createCategory", { name: "Приборы", parentId: "1" }),
    (error) => error.redirectTo === "/equipment/categories");
  assert.equal(app.rows()[2].parentId, 1);
  assert.equal(app.rows()[2].sortOrder, 1);
});

test("quick creation adds a subcategory to the selected root without redirecting", async () => {
  const seed = [
    category(1, "Камеры и трансляции"), category(2, "Звук"),
    category(3, "Объективы", 1, { sortOrder: 7 }), category(4, "Видеокамеры", 2),
  ];
  const app = setup(seed);
  assert.equal((await app.call("createSubcategory", { name: "  Видеокамеры  ", parentId: "1" })).ok, true);
  const created = app.rows().at(-1);
  assert.equal(created.name, "Видеокамеры");
  assert.equal(created.parentId, 1);
  assert.equal(created.slug, "videokamery");
  assert.equal(created.sortOrder, 8);
  assert.deepEqual(app.rows().slice(0, seed.length), seed);
  assert.ok(app.invalidated.some(([path]) => path === "/equipment/categories"));
  assert.ok(app.invalidated.some(([path]) => path === "/equipment"));
});

test("quick creation rejects a missing, invalid, deleted, or non-root parent", async () => {
  const seed = [category(1, "Свет"), category(2, "Стойки", 1)];
  for (const fields of [{}, ...["", "0", "1.5", "999", "2", "4294967296"].map((parentId) => ({ parentId }))]) {
    const app = setup(seed);
    assert.ok((await app.call("createSubcategory", { name: "Новая", ...fields })).error);
    assert.deepEqual(app.rows(), seed);
    assert.equal(app.invalidated.length, 0);
  }
});

test("quick creation rejects duplicate names in the selected root", async () => {
  const seed = [category(1, "Звук"), category(2, "Микрофоны", 1)];
  const app = setup(seed);
  assert.ok((await app.call("createSubcategory", { name: "МИКРОФОНЫ", parentId: "1" })).error);
  assert.deepEqual(app.rows(), seed);
  assert.equal(app.invalidated.length, 0);
});

test("duplicate names are rejected within a parent regardless of case", async () => {
  const app = setup([category(1, "Звук"), category(2, "Микрофоны", 1)]);
  assert.ok((await app.call("createCategory", { name: "звук" })).error);
  assert.ok((await app.call("createCategory", { name: "МИКРОФОНЫ", parentId: "1" })).error);
  assert.equal(app.rows().length, 2);
});

test("different names with the same slug get a unique suffix and respect the 64-character limit", async () => {
  const stem = "a".repeat(64);
  const app = setup([category(1, "Existing", null, { slug: stem })]);
  await assert.rejects(app.call("createCategory", { name: "a".repeat(255) }),
    (error) => error.redirectTo === "/equipment/categories");
  assert.equal(app.rows()[1].slug, `${"a".repeat(62)}-2`);
  assert.equal(app.rows()[1].slug.length, 64);
});

test("renaming preserves the existing slug", async () => {
  const app = setup([category(1, "Свет", null, { slug: "light" })]);
  assert.equal((await app.call("updateCategory", { id: "1", name: "Освещение", parentId: "" })).ok, true);
  assert.equal(app.rows()[0].name, "Освещение");
  assert.equal(app.rows()[0].slug, "light");
});

test("slug collision detection respects the database's case-insensitive comparison", async () => {
  const app = setup([category(1, "Кинокамеры", null, { slug: "CAMERAS" })]);
  await assert.rejects(app.call("createCategory", { name: "Cameras" }),
    (error) => error.redirectTo === "/equipment/categories");
  assert.equal(app.rows()[1].slug, "cameras-2");
});

test("a child can move to another root and is appended after its new siblings", async () => {
  const app = setup([
    category(1, "Первый"), category(2, "Второй"),
    category(3, "Камеры", 1, { slug: "cameras" }),
    category(4, "Объективы", 2, { sortOrder: 4, slug: "cameras" }),
  ]);
  assert.equal((await app.call("updateCategory", { id: "3", name: "Камеры", parentId: "2" })).ok, true);
  const moved = app.rows().find((row) => row.id === 3);
  assert.equal(moved.parentId, 2);
  assert.equal(moved.sortOrder, 5);
  assert.equal(moved.slug, "cameras-2");
});

test("moving into a section with a duplicate name does not change the original category", async () => {
  const seed = [category(1, "Первый"), category(2, "Второй"), category(3, "Камеры", 1), category(4, "Камеры", 2)];
  const app = setup(seed);
  assert.ok((await app.call("updateCategory", { id: "3", name: "Камеры", parentId: "2" })).error);
  assert.deepEqual(app.rows(), seed);
});

test("updates cannot turn roots into children, children into roots, or create nested branches", async () => {
  const seed = [category(1, "Звук"), category(2, "Свет"), category(3, "Микрофоны", 1), category(4, "Динамические", 3)];
  for (const fields of [
    { id: "1", parentId: "2" }, { id: "3", parentId: "" },
    { id: "3", parentId: "3" }, { id: "3", parentId: "4" },
    { id: "3", parentId: "2" }, { id: "3", parentId: "999" },
  ]) {
    const app = setup(seed);
    assert.ok((await app.call("updateCategory", { name: "Новое", ...fields })).error);
    assert.deepEqual(app.rows(), seed);
  }
});

test("categories containing products cannot be deleted", async () => {
  const seed = [category(1, "Звук"), category(2, "Микрофоны", 1)];
  const app = setup(seed, { products: { 2: 1 } });
  assert.match((await app.call("deleteCategory", { id: "2" })).error, /товары/);
  assert.deepEqual(app.rows(), seed);
  assert.equal(app.invalidated.length, 0);
});

test("roots containing even empty children cannot be deleted", async () => {
  const seed = [category(1, "Свет"), category(2, "Стойки", 1)];
  const app = setup(seed);
  assert.match((await app.call("deleteCategory", { id: "1" })).error, /подкатегории/);
  assert.deepEqual(app.rows(), seed);
});

test("empty categories can be deleted and dependent screens are refreshed", async () => {
  const app = setup([category(1, "Пустой")]);
  assert.equal((await app.call("deleteCategory", { id: "1" })).ok, true);
  assert.equal(app.rows().length, 0);
  assert.ok(app.invalidated.some(([path]) => path === "/equipment"));
  assert.ok(app.invalidated.some(([path]) => path === "/inventarization/[id]"));
});

test("a foreign key race returns a readable error and does not invalidate pages", async () => {
  const seed = [category(1, "Пустой")];
  const app = setup(seed, { deleteError: "P2003" });
  assert.ok((await app.call("deleteCategory", { id: "1" })).error);
  assert.deepEqual(app.rows(), seed);
  assert.equal(app.invalidated.length, 0);
});

test("write conflicts roll back and retry without creating duplicate records", async () => {
  const app = setup([], { conflicts: 2 });
  await assert.rejects(app.call("createCategory", { name: "Камеры" }),
    (error) => error.redirectTo === "/equipment/categories");
  assert.equal(app.transactions(), 3);
  assert.equal(app.rows().length, 1);
});

test("write conflict retries are bounded and leave the database unchanged on exhaustion", async () => {
  const app = setup([], { conflicts: 3 });
  assert.ok((await app.call("createCategory", { name: "Камеры" })).error);
  assert.equal(app.transactions(), 3);
  assert.equal(app.rows().length, 0);
  assert.equal(app.invalidated.length, 0);
});

test("missing categories and malformed IDs are handled without mutations", async () => {
  const app = setup();
  for (const id of ["999", "1.5", "1e2", "-1", "4294967296"]) {
    assert.ok((await app.call("deleteCategory", { id })).error);
    assert.ok((await app.call("updateCategory", { id, name: "Камеры", parentId: "" })).error);
  }
  assert.equal(app.rows().length, 0);
});
