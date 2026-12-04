import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/equipment/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const seed = {
  id: 1001,
  name: "Sony FX3",
  categoryId: 11,
  price: "5000.00",
  stock: 2,
  kit: "аккумулятор, зарядное устройство",
  image: null,
  itemOrder: 3,
  isActive: true,
};

// Test mutations against an isolated fixture without loading the application's database.
function setup(options = {}) {
  const product = structuredClone(seed);
  const categories = [
    { id: 1, parentId: null },
    { id: 2, parentId: null },
    { id: 11, parentId: 1 },
    { id: 21, parentId: 2 },
  ];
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
        product: {
          async findUnique({ where }) {
            assert.equal(authenticated, true);
            reads++;
            if (options.readError) throw new Error("Database unavailable");
            return product.id === where.id ? structuredClone(product) : null;
          },
          async update({ where, data }) {
            assert.equal(authenticated, true);
            assert.equal(where.id, product.id);
            if (options.updateError) {
              throw Object.assign(new Error("Update failed"), { code: options.updateError });
            }
            writes++;
            Object.assign(product, data);
            return structuredClone(product);
          },
        },
        category: {
          async findUnique({ where }) {
            assert.equal(authenticated, true);
            reads++;
            return categories.find((category) => category.id === where.id) ?? null;
          },
        },
      },
    },
    "next/cache": { revalidatePath: (...args) => invalidated.push(args) },
    "next/navigation": {
      redirect() { throw new Error("Quick edits must stay on the equipment list"); },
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
    saveProduct(fields = {}) {
      const data = new FormData();
      const values = {
        productId: "1001", name: seed.name, categoryId: "11",
        price: seed.price, stock: String(seed.stock), kit: seed.kit, ...fields,
      };
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined) data.set(key, value);
      }
      return actionModule.exports.updateProduct({}, data);
    },
    save(fields = {}) {
      const data = new FormData();
      const values = { productId: "1001", name: seed.name, categoryId: "11", ...fields };
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined) data.set(key, value);
      }
      return actionModule.exports.updateProductDetails({}, data);
    },
    product: () => structuredClone(product),
    reads: () => reads,
    writes: () => writes,
    invalidated,
  };
}

test("editing product details requires authentication before database access", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.save(), /Authentication required/);
  assert.equal(app.reads(), 0);
  assert.equal(app.writes(), 0);
});

test("invalid names and IDs are rejected before reading or writing products", async () => {
  for (const fields of [
    { name: undefined }, { name: "   " }, { name: "a".repeat(513) },
    ...[undefined, "", "0", "-1", "1.5", "2147483648"].map((productId) => ({ productId })),
    ...[undefined, "", "0", "-1", "1.5", "4294967296"].map((categoryId) => ({ categoryId })),
  ]) {
    const app = setup();
    assert.ok((await app.save(fields)).error);
    assert.equal(app.reads(), 0);
    assert.equal(app.writes(), 0);
    assert.equal(app.invalidated.length, 0);
    assert.deepEqual(app.product(), seed);
  }
});

test("a stale product cannot be edited", async () => {
  const app = setup();
  assert.match((await app.save({ productId: "999" })).error, /Товар не найден/);
  assert.equal(app.writes(), 0);
  assert.equal(app.invalidated.length, 0);
});

test("only existing subcategories can be selected", async () => {
  for (const categoryId of ["1", "2", "999"]) {
    const app = setup();
    assert.match((await app.save({ categoryId })).error, /подкатегорию/);
    assert.equal(app.writes(), 0);
    assert.deepEqual(app.product(), seed);
    assert.equal(app.invalidated.length, 0);
  }
});

test("a quick edit trims the name and moves a product to another section's subcategory", async () => {
  const app = setup();
  assert.equal((await app.save({ name: "  Sony FX3 Cinema  ", categoryId: "21" })).ok, true);
  assert.equal(app.writes(), 1);
  assert.deepEqual(app.product(), { ...seed, name: "Sony FX3 Cinema", categoryId: 21 });
  for (const path of ["/equipment", "/equipment/categories", "/equipment/1001", "/inventarization"]) {
    assert.ok(app.invalidated.some(([invalidated]) => invalidated === path));
  }
  assert.ok(app.invalidated.some(([path, type]) => path === "/inventarization/[id]" && type === "page"));
});

test("a failed update leaves the product unchanged and does not invalidate pages", async () => {
  for (const updateError of ["P2025", "P2003", "UNKNOWN"]) {
    const app = setup({ updateError });
    assert.ok((await app.save({ name: "Новая камера", categoryId: "21" })).error);
    assert.equal(app.writes(), 0);
    assert.deepEqual(app.product(), seed);
    assert.equal(app.invalidated.length, 0);
  }
});

test("a database read failure returns an error without changing the product", async () => {
  const app = setup({ readError: true });
  assert.ok((await app.save()).error);
  assert.equal(app.writes(), 0);
  assert.equal(app.invalidated.length, 0);
  assert.deepEqual(app.product(), seed);
});

test("the full product form authenticates before database access", async () => {
  const app = setup({ unauthorized: true });
  await assert.rejects(app.saveProduct(), /Authentication required/);
  assert.equal(app.reads(), 0);
  assert.equal(app.writes(), 0);
});

test("the full product form rejects invalid fields before touching the database", async () => {
  for (const fields of [
    { productId: "2147483648" }, { productId: "0" }, { name: "" }, { name: "a".repeat(513) },
    { categoryId: "0" }, { categoryId: "4294967296" },
    ...[undefined, "", " ", "-1", "1.234", "NaN", "Infinity", "100000000", "1e3"].map((price) => ({ price })),
    ...[undefined, "", " ", "-1", "1.5", "2147483648", "1e3"].map((stock) => ({ stock })),
  ]) {
    const app = setup();
    assert.ok((await app.saveProduct(fields)).error, JSON.stringify(fields));
    assert.equal(app.reads(), 0);
    assert.equal(app.writes(), 0);
    assert.deepEqual(app.product(), seed);
  }
});

test("the full product form saves all editable fields in one write and returns normalized values", async () => {
  const app = setup();
  const result = await app.saveProduct({
    name: "  Sony FX3 Cinema  ", categoryId: "21", price: "1250,50", stock: "0", kit: "  чехол  ",
  });
  assert.equal(result.ok, true);
  assert.equal(app.writes(), 1);
  const edited = { name: "Sony FX3 Cinema", categoryId: 21, price: "1250.50", stock: 0, kit: "чехол" };
  assert.equal(JSON.stringify(result.product), JSON.stringify(edited));
  assert.deepEqual(app.product(), { ...seed, ...edited });
  for (const path of ["/equipment", "/equipment/categories", "/equipment/1001", "/inventarization"]) {
    assert.ok(app.invalidated.some(([invalidated]) => invalidated === path));
  }
  assert.ok(app.invalidated.some(([path, type]) => path === "/inventarization/[id]" && type === "page"));
});

test("the full product form accepts a zero price and removes an empty kit", async () => {
  const app = setup();
  assert.equal((await app.saveProduct({ price: "0", kit: "  " })).ok, true);
  assert.equal(app.product().price, "0.00");
  assert.equal(app.product().kit, null);
});

test("deleted products and missing or root categories cannot be saved from the full form", async () => {
  for (const fields of [{ productId: "999" }, ...["1", "2", "999"].map((categoryId) => ({ categoryId }))]) {
    const app = setup();
    assert.ok((await app.saveProduct(fields)).error);
    assert.equal(app.writes(), 0);
    assert.deepEqual(app.product(), seed);
    assert.equal(app.invalidated.length, 0);
  }
});

test("a failed full update never leaves some of the editable fields saved", async () => {
  for (const options of [{ readError: true }, ...["P2025", "P2003", "UNKNOWN"].map((updateError) => ({ updateError }))]) {
    const app = setup(options);
    assert.ok((await app.saveProduct({ name: "Новая камера", price: "100", stock: "3", kit: "" })).error);
    assert.equal(app.writes(), 0);
    assert.deepEqual(app.product(), seed);
    assert.equal(app.invalidated.length, 0);
  }
});
