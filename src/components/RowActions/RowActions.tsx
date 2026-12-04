"use client";

import { createContext, useState, type ReactNode } from "react";
import { ActionMenu, ActionMenuItem } from "../ActionMenu/ActionMenu";
import Drawer from "../Drawer/Drawer";

/** `close` для автозакрытия Drawer после успешного submit формы. */
export const RowActionsCloseContext = createContext<(() => void) | null>(null);

export type RowAction = {
  /** Название пункта в меню действий */
  label: string;
  tone?: "default" | "danger";
  href?: string;
  disabled?: boolean;
  /**
   * Заголовок Drawer. Нужен вместе с `content`.
   * Может отличаться от `label` (например, с номером заказа).
   */
  title?: string;
  /** Тело Drawer */
  content?: ReactNode;
};

type RowActionsProps = {
  actions: RowAction[];
  /** aria-label / подпись меню */
  menuLabel?: string;
};

export default function RowActions({
  actions,
  menuLabel = "Действия",
}: RowActionsProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const active =
    activeIndex !== null ? (actions[activeIndex] ?? null) : null;

  function close() {
    setActiveIndex(null);
  }

  return (
    <>
      <ActionMenu label={menuLabel}>
        {actions.map((action, index) => {
          const opensDrawer = action.content != null;

          return (
            <ActionMenuItem
              key={index}
              tone={action.tone}
              href={opensDrawer ? undefined : action.href}
              disabled={action.disabled}
              onSelect={
                opensDrawer
                  ? () => {
                      if (action.disabled) return;
                      setActiveIndex(index);
                    }
                  : undefined
              }
            >
              {action.label}
            </ActionMenuItem>
          );
        })}
      </ActionMenu>

      <Drawer
        open={active != null && active.content != null}
        close={close}
        title={active?.title ?? active?.label ?? ""}
      >
        {active != null && active.content != null ? (
          <RowActionsCloseContext.Provider value={close}>
            <div key={activeIndex}>{active.content}</div>
          </RowActionsCloseContext.Provider>
        ) : null}
      </Drawer>
    </>
  );
}
