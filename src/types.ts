import type { Phase } from "./workflow";

export type ArtifactKind = "PPTX" | "DOCX" | "BUILD";

export interface Artifact {
  id: string;
  kind: ArtifactKind;
  name: string;
  version: number;
  hash: string;
  state: "DRAFT" | "APPROVED";
  r2Key?: string;
  size?: number;
  contentType?: string;
}

export interface AuditEvent {
  id: string;
  at: string;
  text: string;
}

export interface Project {
  id: string;
  title: string;
  brief: string;
  mode: string;
  status: "ACTIVE" | "WAITING_APPROVAL" | "COMPLETED";
  createdAt: string;
  phases: Phase[];
  artifacts: Artifact[];
  events: AuditEvent[];
}
