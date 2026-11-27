import type { Artifact, Project } from "./types";

const baseUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

function endpoint(path: string) {
  return `${baseUrl}${path}`;
}

async function responseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: `HTTP ${response.status}` })) as { error?: string };
    throw new Error(payload.error || `HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function fetchProjects(signal?: AbortSignal) {
  const response = await fetch(endpoint("/api/projects"), { signal, headers: { Accept: "application/json" } });
  const payload = await responseJson<{ projects: Project[] }>(response);
  return payload.projects;
}

export async function saveProject(project: Project) {
  const response = await fetch(endpoint(`/api/projects/${encodeURIComponent(project.id)}`), {
    method: "PUT",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(project),
  });
  await responseJson<{ ok: true }>(response);
}

export async function uploadArtifactContent(project: Project, artifact: Artifact, blob: Blob, fileName: string) {
  const response = await fetch(endpoint(`/api/projects/${encodeURIComponent(project.id)}/artifacts/${encodeURIComponent(artifact.id)}/content`), {
    method: "POST",
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      "X-File-Name": encodeURIComponent(fileName),
    },
    body: blob,
  });
  return responseJson<{ ok: true; r2Key: string; size: number }>(response);
}

export async function fetchArtifactContent(projectId: string, artifactId: string) {
  const response = await fetch(endpoint(`/api/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/content`));
  if (!response.ok) throw new Error(`Không thể tải artifact từ R2 (HTTP ${response.status}).`);
  return response.blob();
}
