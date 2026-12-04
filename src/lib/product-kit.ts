/** «карта SD, батарея, чехол» → ["карта SD", "батарея", "чехол"] */
export function formatProductKit(kit: string | null | undefined): string[] {
  if (!kit) return [];
  return kit
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
