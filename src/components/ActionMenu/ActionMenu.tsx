"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import styles from "./action-menu.module.css";

type ActionMenuContextValue = {
  close: () => void;
};

const ActionMenuContext = createContext<ActionMenuContextValue | null>(null);

function getMenuItems(menu: HTMLUListElement | null) {
  return Array.from(menu?.querySelectorAll<HTMLElement>(
    '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]',
  ) ?? []).filter((item) => !item.matches(':disabled, [aria-disabled="true"]'));
}

function focusItem(item: HTMLElement | undefined) {
  item?.focus({ preventScroll: true });
  item?.scrollIntoView({ block: "nearest" });
}

function useActionMenuContext() {
  const ctx = useContext(ActionMenuContext);
  if (!ctx) {
    throw new Error("ActionMenuItem must be used inside ActionMenu");
  }
  return ctx;
}

function KebabIcon() {
  return (
    <svg
      className={styles.triggerIcon}
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
    >
      <circle cx="12" cy="5" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="19" r="1.6" fill="currentColor" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      className={styles.chevronIcon}
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 9l6 6 6-6"
      />
    </svg>
  );
}

type ActionMenuProps = {
  children: ReactNode;
  /** Accessible name; for icon trigger also the only visible label via aria-label. */
  label?: string;
  /**
   * Custom trigger content. Default: kebab icon.
   * For outline filters pass the current value text, e.g. "Непроверенные".
   */
  trigger?: ReactNode;
  /** Visual style of the trigger button. */
  triggerVariant?: "icon" | "outline";
  /** Menu alignment relative to the trigger. */
  menuAlign?: "start" | "end";
  disabled?: boolean;
  fullWidth?: boolean;
};

export function ActionMenu({
  children,
  label = "Действия",
  trigger,
  triggerVariant = "icon",
  menuAlign = "end",
  disabled = false,
  fullWidth = false,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const initialFocus = useRef<"first" | "last" | "selected">("selected");
  const typeahead = useRef({ text: "", time: 0 });
  const menuId = useId();
  const expanded = open && !disabled;

  function close() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function openMenu(focus: "first" | "last" | "selected" = "selected") {
    initialFocus.current = focus;
    typeahead.current.text = "";
    setOpen(true);
  }

  if (open && disabled) setOpen(false);
  const isOutline = triggerVariant === "outline";
  const triggerContent = trigger ?? <KebabIcon />;

  useEffect(() => {
    if (!expanded) return;

    const items = getMenuItems(menuRef.current);
    focusItem(initialFocus.current === "last" ? items.at(-1)
      : initialFocus.current === "selected"
        ? items.find((item) => item.dataset.selected === "true") ?? items[0]
        : items[0]);

    function onPointerDown(event: PointerEvent) {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [expanded]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLUListElement>) {
    const items = getMenuItems(menuRef.current);
    const currentIndex = items.findIndex((item) => item === document.activeElement);

    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        const next = event.key === "ArrowDown" ? currentIndex + 1
          : currentIndex < 0 ? items.length - 1 : currentIndex - 1;
        focusItem(items[(next + items.length) % items.length]);
        return;
      }
      case "Home":
      case "End":
        event.preventDefault();
        focusItem(event.key === "Home" ? items[0] : items.at(-1));
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        items[currentIndex]?.click();
        return;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      case "Tab":
        close();
        return;
    }

    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const now = Date.now();
    const text = (now - typeahead.current.time < 700 ? typeahead.current.text : "")
      + event.key.toLocaleLowerCase();
    typeahead.current = { text, time: now };
    const query = [...text].every((letter) => letter === text[0]) ? text[0] : text;
    const start = query.length === 1 ? currentIndex + 1 : Math.max(0, currentIndex);
    for (let offset = 0; offset < items.length; offset++) {
      const item = items[(start + offset) % items.length];
      const text = (item.querySelector("[data-menu-label]")?.textContent ?? item.textContent ?? "")
        .trim().toLocaleLowerCase();
      if (text.startsWith(query)) {
        focusItem(item);
        break;
      }
    }
  }

  return (
    <div
      className={[styles.root, fullWidth ? styles.fullWidth : ""].filter(Boolean).join(" ")}
      ref={rootRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={[
          styles.trigger,
          isOutline ? styles.triggerOutline : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={expanded ? menuId : undefined}
        disabled={disabled}
        onClick={() => expanded ? close() : openMenu()}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu(event.key === "ArrowUp" ? "last" : "first");
          } else if (event.key === "Escape" && expanded) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        {isOutline ? (
          <>
            <span className={styles.triggerText}>{triggerContent}</span>
            <ChevronIcon />
          </>
        ) : (
          triggerContent
        )}
      </button>

      {expanded ? (
        <ActionMenuContext.Provider value={{ close }}>
          <ul
            ref={menuRef}
            id={menuId}
            className={[
              styles.menu,
              menuAlign === "start" ? styles.menuAlignStart : "",
            ]
              .filter(Boolean)
              .join(" ")}
            role="menu"
            aria-label={label}
            onKeyDown={handleMenuKeyDown}
          >
            {children}
          </ul>
        </ActionMenuContext.Provider>
      ) : null}
    </div>
  );
}

export type ActionMenuItemProps = {
  children: ReactNode;
  tone?: "default" | "danger";
  href?: string;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "onClick" | "type">;

export function ActionMenuItem({
  children,
  tone = "default",
  href,
  disabled,
  selected,
  onSelect,
  ...rest
}: ActionMenuItemProps) {
  const { close } = useActionMenuContext();
  const className = [
    styles.item,
    tone === "danger" ? styles.itemDanger : "",
    selected ? styles.itemSelected : "",
  ]
    .filter(Boolean)
    .join(" ");

  function handleSelect() {
    if (disabled) return;
    close();
    onSelect?.();
  }

  const content = (
    <>
      <span className={styles.itemLabel} data-menu-label>{children}</span>
      {selected ? (
        <svg
          className={styles.itemIndicator}
          viewBox="0 0 16 16"
          width="16"
          height="16"
          aria-hidden="true"
        >
          <path
            d="M5 3H2v10h3m6-10h3v10h-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <rect x="6" y="6" width="4" height="4" fill="currentColor" />
        </svg>
      ) : null}
    </>
  );

  return (
    <li role="none">
      {href && !disabled ? (
        <Link
          href={href}
          role="menuitem"
          className={className}
          aria-current={selected ? "true" : undefined}
          data-selected={selected ? "true" : undefined}
          tabIndex={-1}
          onClick={handleSelect}
        >
          {content}
        </Link>
      ) : (
        <button
          type="button"
          role={selected === undefined ? "menuitem" : "menuitemradio"}
          className={className}
          disabled={disabled}
          aria-checked={selected === undefined ? undefined : selected}
          data-selected={selected ? "true" : undefined}
          tabIndex={-1}
          onClick={handleSelect}
          {...rest}
        >
          {content}
        </button>
      )}
    </li>
  );
}
