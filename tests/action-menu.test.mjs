import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadComponent(path, dependencies) {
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
    require(name) {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      assert.ok(name === "react" || name === "react/jsx-runtime", `Unexpected dependency: ${name}`);
      return require(name);
    },
  });
  return componentModule.exports;
}

const { ActionMenu, ActionMenuItem } = loadComponent("../src/components/ActionMenu/ActionMenu.tsx", {
  "next/link": ({ children, ...props }) => createElement("a", props, children),
  "./action-menu.module.css": {
    root: "root", fullWidth: "fullWidth", trigger: "trigger", triggerOutline: "triggerOutline",
  },
});
const { Status } = loadComponent("../src/components/Status/Status.tsx", {
  "./status.module.css": { status: "status", dot: "dot" },
});

function render(props = {}) {
  return renderToStaticMarkup(createElement(ActionMenu, props,
    createElement(ActionMenuItem, { onSelect() {} }, "Изменить"),
  ));
}

test("the existing action trigger renders on the server without opening or submitting a form", () => {
  const markup = render();
  assert.ok(markup.includes('aria-label="Действия"'));
  assert.ok(markup.includes('aria-haspopup="menu"'));
  assert.ok(markup.includes('aria-expanded="false"'));
  assert.ok(markup.includes('type="button"'));
  assert.equal((markup.match(/<circle/g) ?? []).length, 3);
  assert.ok(!markup.includes('role="menu"'));
});

test("a status renderer preserves its colored dot and label in the trigger", () => {
  for (const [label, tone] of [["Ожидает оплаты", "pending"], ["Выполнен", "done"], ["Отменен", "cancelled"]]) {
    const markup = render({
      label: `Статус заказа: ${label}`,
      triggerVariant: "outline",
      trigger: createElement(Status, { label, tone }),
    });
    assert.ok(markup.includes(`data-tone="${tone}"`));
    assert.ok(markup.includes('class="dot"'));
    assert.ok(markup.includes(`aria-label="Статус заказа: ${label}"`));
  }
});

test("pending forms can disable the trigger before any menu interaction", () => {
  const markup = render({ disabled: true, trigger: "Категория", triggerVariant: "outline" });
  assert.match(markup, /<button[^>]*\sdisabled=""/);
  assert.ok(markup.includes('aria-expanded="false"'));
  assert.ok(!markup.includes('role="menu"'));
});

test("form fields can fill their column and display category labels without status-specific logic", () => {
  const markup = render({
    label: "Категория товара: Свет / Стойки",
    trigger: "Свет / Стойки",
    triggerVariant: "outline",
    fullWidth: true,
  });
  assert.ok(markup.includes('class="root fullWidth"'));
  assert.ok(markup.includes('class="trigger triggerOutline"'));
  assert.ok(markup.includes("Свет / Стойки"));
  assert.ok(!markup.includes("data-tone"));
});
