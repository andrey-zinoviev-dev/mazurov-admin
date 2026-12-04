"use client";

import { useActionState, useContext, type ReactNode } from "react";
import { RowActionsCloseContext } from "@/components/RowActions/RowActions";
import styles from "./form.module.css";

export type ActionFormState = {
  error?: string;
  ok?: boolean;
};

type ActionFormProps<S extends ActionFormState> = {
  action: (prevState: Awaited<S>, formData: FormData) => S | Promise<S>;
  initialState?: Awaited<S>;
  submitLabel: string;
  pendingLabel?: string;
  submitDisabled?: boolean;
  /** Вторичная кнопка: вызывает onDismiss или закрывает Drawer без submit. */
  dismissLabel?: string;
  onDismiss?: () => void;
  noValidate?: boolean;
  onSuccess?: (state: S) => void;
  children: ReactNode | ((pending: boolean) => ReactNode);
};

export function ActionForm<S extends ActionFormState>({
  action,
  initialState,
  submitLabel,
  pendingLabel,
  submitDisabled = false,
  dismissLabel,
  onDismiss,
  noValidate,
  onSuccess,
  children,
}: ActionFormProps<S>) {
  const close = useContext(RowActionsCloseContext);
  const [state, formAction, pending] = useActionState<S, FormData>(
    async (previous, formData) => {
      const result = await action(previous, formData);
      if (result.ok) {
        onSuccess?.(result);
        close?.();
      }
      return result;
    },
    initialState ?? ({} as Awaited<S>),
  );

  return (
    <div>
      <form className={styles.form} action={formAction} noValidate={noValidate} aria-busy={pending}>
        {typeof children === "function" ? children(pending) : children}
        <div className={styles.actions}>
          <button type="submit" className={styles.submit} disabled={pending || submitDisabled}>
            {pending ? (pendingLabel ?? `${submitLabel}…`) : submitLabel}
          </button>
          {dismissLabel ? (
            <button
              type="button"
              className={styles.dismiss}
              disabled={pending}
              onClick={() => (onDismiss ?? close)?.()}
            >
              {dismissLabel}
            </button>
          ) : null}
        </div>
      </form>
      {state.error ? <p className={styles.error} role="alert">{state.error}</p> : null}
    </div>
  );
}
