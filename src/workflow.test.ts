import { describe, expect, it } from "vitest";
import { advancePhases, approvePhase, createPhases } from "./workflow";

describe("workflow", () => {
  it("starts at intake and advances through research", () => {
    const afterA = advancePhases(createPhases());
    expect(afterA[0].state).toBe("SUCCEEDED");
    expect(afterA[1].state).toBe("RUNNING");
  });

  it("pauses at approval gates", () => {
    let phases = createPhases();
    phases = advancePhases(phases);
    phases = advancePhases(phases);
    phases = advancePhases(phases);
    phases = advancePhases(phases);
    expect(phases[3].state).toBe("WAITING_APPROVAL");
    phases = approvePhase(phases, "D");
    expect(phases[4].state).toBe("RUNNING");
  });
});
