"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { createInventarizationDraftStore } from "@/lib/inventarization-drafts";

const EditorContext = createContext<ReturnType<typeof createInventarizationDraftStore> | null>(null);

export function InventarizationEditorProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createInventarizationDraftStore);
  return <EditorContext.Provider value={store}>{children}</EditorContext.Provider>;
}

export function useInventarizationEditor() {
  const store = useContext(EditorContext);
  if (!store) throw new Error("Inventarization editor requires InventarizationEditorProvider");
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return { store, state };
}
