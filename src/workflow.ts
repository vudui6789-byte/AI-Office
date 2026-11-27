export type PhaseKey = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export type PhaseState = "PENDING" | "RUNNING" | "WAITING_APPROVAL" | "SUCCEEDED" | "BLOCKED";

export interface Phase {
  key: PhaseKey;
  title: string;
  owner: string;
  state: PhaseState;
}

export const phaseTemplate: Omit<Phase, "state">[] = [
  { key: "A", title: "Tiếp nhận", owner: "Intake Analyst" },
  { key: "B", title: "Nghiên cứu", owner: "Research Lead" },
  { key: "C", title: "Phương án", owner: "Proposal Specialist" },
  { key: "D", title: "Trình duyệt", owner: "Executive Reviewer" },
  { key: "E", title: "Đặc tả", owner: "Solution Architect" },
  { key: "F", title: "Phát triển", owner: "Developer" },
  { key: "G", title: "Kiểm thử", owner: "QA & Security" },
  { key: "H", title: "Đo hiệu quả", owner: "Kaizen Analyst" },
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
