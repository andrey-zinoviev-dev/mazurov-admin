export type StatusTone = "done" | "pending" | "cancelled";

export type StatusView = {
  label: string;
  tone: StatusTone;
};
