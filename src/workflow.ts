export type PhaseKey = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export type PhaseState = "PENDING" | "RUNNING" | "WAITING_APPROVAL" | "SUCCEEDED" | "BLOCKED";

export interface Phase {
  key: PhaseKey;
  title: string;
  owner: string;
  state: PhaseState;
}

export const phaseTemplate: Omit<Phase, "state">[] = [
  { key: "A", title: "Tiếp nhận & làm rõ", owner: "Insight · ChatGPT" },
  { key: "B", title: "Nghiên cứu & dữ liệu", owner: "Insight + Excel Pro" },
  { key: "C", title: "Xây dựng nội dung", owner: "Slide Studio · Codex" },
  { key: "D", title: "Duyệt phương án", owner: "Human-in-the-loop" },
  { key: "E", title: "Thiết kế giải pháp", owner: "Dev Forge · Codex" },
  { key: "F", title: "Phát triển & tự động hóa", owner: "Dev Forge + Excel Pro" },
  { key: "G", title: "Kiểm thử & duyệt", owner: "Dev Forge + Insight" },
  { key: "H", title: "Video & bàn giao", owner: "Muse · Muse AI" },
];

export function createPhases(): Phase[] {
  return phaseTemplate.map((phase, index) => ({ ...phase, state: index === 0 ? "RUNNING" : "PENDING" }));
}

export function advancePhases(phases: Phase[]): Phase[] {
  const current = phases.findIndex((phase) => phase.state === "RUNNING");
  if (current < 0) return phases;
  return phases.map((phase, index) => {
    if (index === current) return { ...phase, state: phase.key === "D" || phase.key === "G" ? "WAITING_APPROVAL" : "SUCCEEDED" };
    if (index === current + 1 && phases[current].key !== "D" && phases[current].key !== "G") return { ...phase, state: "RUNNING" };
    return phase;
  });
}

export function approvePhase(phases: Phase[], key: PhaseKey): Phase[] {
  const current = phases.findIndex((phase) => phase.key === key && phase.state === "WAITING_APPROVAL");
  if (current < 0) return phases;
  return phases.map((phase, index) => index === current
    ? { ...phase, state: "SUCCEEDED" }
    : index === current + 1
      ? { ...phase, state: "RUNNING" }
      : phase);
}
