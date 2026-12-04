export type InventarizationItemValues = {
  actualQty: number | null;
  comment: string | null;
};

export type InventarizationItemDraft = {
  quantity: string;
  comment: string;
};

export type InventarizationDraftRow = {
  saved: InventarizationItemValues;
  draft: InventarizationItemDraft;
  pending: boolean;
  error?: string;
};

export function createInventarizationDraftRow(saved: InventarizationItemValues): InventarizationDraftRow {
  return {
    saved,
    draft: { quantity: saved.actualQty === null ? "" : String(saved.actualQty), comment: saved.comment ?? "" },
    pending: false,
  };
}

export function isValidInventarizationQuantity(value: string) {
  return /^\d+$/.test(value) && Number(value) <= 2_147_483_647;
}

export function isInventarizationRowDirty(row: InventarizationDraftRow) {
  const sameQuantity = row.draft.quantity === ""
    ? row.saved.actualQty === null
    : isValidInventarizationQuantity(row.draft.quantity) && Number(row.draft.quantity) === row.saved.actualQty;
  return !sameQuantity || row.draft.comment.trim() !== (row.saved.comment ?? "");
}

export function hasUnsavedInventarizationRows(rows: Record<string, InventarizationDraftRow>) {
  return Object.values(rows).some((row) => row.pending || isInventarizationRowDirty(row));
}

export function createInventarizationDraftStore() {
  let state: { rows: Record<string, InventarizationDraftRow>; completing: boolean } = {
    rows: {}, completing: false,
  };
  const initialState = state;
  const listeners = new Set<() => void>();

  function publish() {
    listeners.forEach((listener) => listener());
  }

  function putRow(itemId: string, row: InventarizationDraftRow) {
    state = { ...state, rows: { ...state.rows, [itemId]: row } };
    publish();
  }

  return {
    getSnapshot: () => state,
    getServerSnapshot: () => initialState,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    edit(itemId: string, saved: InventarizationItemValues, field: keyof InventarizationItemDraft, value: string) {
      const row = state.rows[itemId] ?? createInventarizationDraftRow(saved);
      if (state.completing || row.pending) return;
      putRow(itemId, { ...row, draft: { ...row.draft, [field]: value }, error: undefined });
    },
    startSaving(itemId: string, saved: InventarizationItemValues, draft: InventarizationItemDraft) {
      const row = state.rows[itemId] ?? createInventarizationDraftRow(saved);
      if (state.completing || row.pending) return false;
      putRow(itemId, { ...row, draft, pending: true, error: undefined });
      return true;
    },
    saved(itemId: string, saved: InventarizationItemValues) {
      putRow(itemId, createInventarizationDraftRow(saved));
    },
    failed(itemId: string, error: string) {
      const row = state.rows[itemId];
      if (row) putRow(itemId, { ...row, pending: false, error });
    },
    beginCompletion() {
      if (state.completing || hasUnsavedInventarizationRows(state.rows)) return false;
      state = { ...state, completing: true };
      publish();
      return true;
    },
    endCompletion() {
      state = { ...state, completing: false };
      publish();
    },
  };
}
