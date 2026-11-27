interface Env {
  DB: D1Database;
  ARTIFACTS: R2Bucket;
  ASSETS: Fetcher;
}

interface PhaseInput {
  key: string;
  title: string;
  owner: string;
  state: string;
}

interface ArtifactInput {
  id: string;
  kind: string;
  name: string;
  version: number;
  hash: string;
  state: string;
  r2Key?: string;
  size?: number;
  contentType?: string;
}

interface AuditEventInput {
  id: string;
  at: string;
  text: string;
}

interface ProjectInput {
  id: string;
  title: string;
  brief: string;
  mode: string;
  status: string;
  createdAt: string;
  phases: PhaseInput[];
  artifacts: ArtifactInput[];
  events: AuditEventInput[];
}

interface ProjectRow {
  id: string;
  title: string;
  brief: string;
  mode: string;
  status: string;
  created_at: string;
}

interface PhaseRow {
  project_id: string;
  phase_key: string;
  title: string;
  owner: string;
  state: string;
  ordinal: number;
}

interface ArtifactRow {
  id: string;
  project_id: string;
  kind: string;
  name: string;
  version: number;
  hash: string;
  state: string;
  r2_key: string | null;
  size: number | null;
  content_type: string | null;
}

interface AuditRow {
  id: string;
  project_id: string;
  at: string;
  text: string;
}

const MAX_JSON_BYTES = 1_000_000;
const MAX_ARTIFACT_BYTES = 25_000_000;
const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
const projectStatuses = new Set(["ACTIVE", "WAITING_APPROVAL", "COMPLETED"]);
const phaseStates = new Set(["PENDING", "RUNNING", "WAITING_APPROVAL", "SUCCEEDED", "BLOCKED"]);
const artifactKinds = new Set(["PPTX", "DOCX", "BUILD"]);
const artifactStates = new Set(["DRAFT", "APPROVED"]);

function json(data: unknown, status = 200, extraHeaders?: HeadersInit) {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers });
}

function text(value: unknown, field: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error(`${field} không hợp lệ.`);
  return value;
}

function validId(value: unknown, field: string) {
  const id = text(value, field, 100);
  if (!idPattern.test(id)) throw new Error(`${field} không hợp lệ.`);
  return id;
}

function validateProject(value: unknown): ProjectInput {
  if (!value || typeof value !== "object") throw new Error("Payload dự án không hợp lệ.");
  const project = value as Partial<ProjectInput>;
  const id = validId(project.id, "Project ID");
  const status = text(project.status, "Trạng thái dự án", 40);
  if (!projectStatuses.has(status)) throw new Error("Trạng thái dự án không hợp lệ.");
  if (!Array.isArray(project.phases) || project.phases.length > 16) throw new Error("Danh sách phase không hợp lệ.");
  if (!Array.isArray(project.artifacts) || project.artifacts.length > 100) throw new Error("Danh sách artifact không hợp lệ.");
  if (!Array.isArray(project.events) || project.events.length > 500) throw new Error("Nhật ký vượt giới hạn 500 sự kiện.");

  const phases = project.phases.map((phase, index) => {
    const key = text(phase.key, `Phase ${index + 1}`, 4);
    const state = text(phase.state, `Trạng thái phase ${key}`, 40);
    if (!phaseStates.has(state)) throw new Error(`Trạng thái phase ${key} không hợp lệ.`);
    return { key, title: text(phase.title, "Tên phase", 160), owner: text(phase.owner, "Owner", 160), state };
  });

  const artifacts = project.artifacts.map((artifact) => {
    const kind = text(artifact.kind, "Loại artifact", 10);
    const state = text(artifact.state, "Trạng thái artifact", 20);
    if (!artifactKinds.has(kind) || !artifactStates.has(state)) throw new Error("Artifact không hợp lệ.");
    if (!Number.isInteger(artifact.version) || artifact.version < 1 || artifact.version > 10_000) throw new Error("Phiên bản artifact không hợp lệ.");
    return {
      id: validId(artifact.id, "Artifact ID"),
      kind,
      name: text(artifact.name, "Tên artifact", 240),
      version: artifact.version,
      hash: text(artifact.hash, "Hash artifact", 160),
      state,
      r2Key: typeof artifact.r2Key === "string" ? artifact.r2Key.slice(0, 900) : undefined,
      size: typeof artifact.size === "number" ? artifact.size : undefined,
      contentType: typeof artifact.contentType === "string" ? artifact.contentType.slice(0, 160) : undefined,
    };
  });

  const events = project.events.map((event) => ({
    id: validId(event.id, "Event ID"),
    at: text(event.at, "Thời gian sự kiện", 80),
    text: text(event.text, "Nội dung sự kiện", 1000),
  }));

  return {
    id,
    title: text(project.title, "Tên dự án", 240),
    brief: text(project.brief, "Mô tả", 5000),
    mode: text(project.mode, "Chế độ", 80),
    status,
    createdAt: text(project.createdAt, "Thời gian tạo", 80),
    phases,
    artifacts,
    events,
  };
}

async function readProject(request: Request) {
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_JSON_BYTES) throw new Error("Payload vượt giới hạn 1 MB.");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_JSON_BYTES) throw new Error("Payload vượt giới hạn 1 MB.");
  return validateProject(JSON.parse(raw) as unknown);
}

async function saveProject(env: Env, project: ProjectInput) {
  const now = new Date().toISOString();
  const artifactIds = project.artifacts.map((artifact) => artifact.id);
  const statements: D1PreparedStatement[] = [
    env.DB.prepare(`
      INSERT INTO projects (id, title, brief, mode, status, created_at, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT(id) DO UPDATE SET title=excluded.title, brief=excluded.brief, mode=excluded.mode,
        status=excluded.status, updated_at=excluded.updated_at
    `).bind(project.id, project.title, project.brief, project.mode, project.status, project.createdAt, now),
    env.DB.prepare("DELETE FROM phases WHERE project_id = ?1").bind(project.id),
    env.DB.prepare(`
      INSERT INTO phases (project_id, phase_key, title, owner, state, ordinal)
      SELECT ?1, json_extract(value, '$.key'), json_extract(value, '$.title'),
        json_extract(value, '$.owner'), json_extract(value, '$.state'), CAST(key AS INTEGER)
      FROM json_each(?2)
    `).bind(project.id, JSON.stringify(project.phases)),
    env.DB.prepare("DELETE FROM audit_events WHERE project_id = ?1").bind(project.id),
    env.DB.prepare(`
      INSERT INTO audit_events (id, project_id, at, text)
      SELECT json_extract(value, '$.id'), ?1, json_extract(value, '$.at'), json_extract(value, '$.text')
      FROM json_each(?2)
    `).bind(project.id, JSON.stringify(project.events)),
    env.DB.prepare(`
      DELETE FROM artifacts
      WHERE project_id = ?1 AND id NOT IN (SELECT value FROM json_each(?2))
    `).bind(project.id, JSON.stringify(artifactIds)),
  ];

  project.artifacts.forEach((artifact) => {
    statements.push(env.DB.prepare(`
      INSERT INTO artifacts (id, project_id, kind, name, version, hash, state, r2_key, size, content_type, created_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
      ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name, version=excluded.version,
        hash=excluded.hash, state=excluded.state,
        r2_key=COALESCE(excluded.r2_key, artifacts.r2_key),
        size=COALESCE(excluded.size, artifacts.size),
        content_type=COALESCE(excluded.content_type, artifacts.content_type)
    `).bind(
      artifact.id, project.id, artifact.kind, artifact.name, artifact.version, artifact.hash, artifact.state,
      artifact.r2Key ?? null, artifact.size ?? null, artifact.contentType ?? null, now,
    ));
  });

  await env.DB.batch(statements);
}

async function listProjects(env: Env) {
  const [projectResult, phaseResult, artifactResult, auditResult] = await env.DB.batch([
    env.DB.prepare("SELECT id, title, brief, mode, status, created_at FROM projects ORDER BY created_at DESC"),
    env.DB.prepare("SELECT project_id, phase_key, title, owner, state, ordinal FROM phases ORDER BY project_id, ordinal"),
    env.DB.prepare("SELECT id, project_id, kind, name, version, hash, state, r2_key, size, content_type FROM artifacts ORDER BY project_id, created_at"),
    env.DB.prepare("SELECT id, project_id, at, text FROM audit_events ORDER BY project_id, at DESC"),
  ]);

  const phases = phaseResult.results as unknown as PhaseRow[];
  const artifacts = artifactResult.results as unknown as ArtifactRow[];
  const events = auditResult.results as unknown as AuditRow[];

  return (projectResult.results as unknown as ProjectRow[]).map((project) => ({
    id: project.id,
    title: project.title,
    brief: project.brief,
    mode: project.mode,
    status: project.status,
    createdAt: project.created_at,
    phases: phases.filter((phase) => phase.project_id === project.id).map((phase) => ({
      key: phase.phase_key,
      title: phase.title,
      owner: phase.owner,
      state: phase.state,
    })),
    artifacts: artifacts.filter((artifact) => artifact.project_id === project.id).map((artifact) => ({
      id: artifact.id,
      kind: artifact.kind,
      name: artifact.name,
      version: artifact.version,
      hash: artifact.hash,
      state: artifact.state,
      ...(artifact.r2_key ? { r2Key: artifact.r2_key } : {}),
      ...(artifact.size !== null ? { size: artifact.size } : {}),
      ...(artifact.content_type ? { contentType: artifact.content_type } : {}),
    })),
    events: events.filter((event) => event.project_id === project.id).map((event) => ({ id: event.id, at: event.at, text: event.text })),
  }));
}

function sameOriginWrite(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (origin && new URL(origin).host !== requestUrl.host) return false;
  return fetchSite !== "cross-site";
}

function fileName(value: string | null, fallback: string) {
  if (!value) return fallback;
  try {
    return decodeURIComponent(value).replace(/[\\/\r\n"]/g, "-").slice(0, 240) || fallback;
  } catch {
    return fallback;
  }
}

async function artifactContent(request: Request, env: Env, projectId: string, artifactId: string) {
  const artifact = await env.DB.prepare(`
    SELECT id, project_id, kind, name, version, hash, state, r2_key, size, content_type
    FROM artifacts WHERE id = ?1 AND project_id = ?2
  `).bind(artifactId, projectId).first<ArtifactRow>();
  if (!artifact) return json({ error: "Không tìm thấy artifact." }, 404);

  if (request.method === "GET") {
    if (!artifact.r2_key) return json({ error: "Artifact chưa có nội dung trong R2." }, 404);
    const object = await env.ARTIFACTS.get(artifact.r2_key, { range: request.headers });
    if (!object || !("body" in object)) return json({ error: "Không tìm thấy object trong R2." }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("ETag", object.httpEtag);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Content-Disposition", `attachment; filename="${fileName(null, artifact.name)}"`);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { status: 200, headers });
  }

  if (request.method !== "POST") return json({ error: "Method không được hỗ trợ." }, 405, { Allow: "GET, POST" });
  if (!sameOriginWrite(request)) return json({ error: "Cross-site write bị từ chối." }, 403);
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_ARTIFACT_BYTES) return json({ error: "Artifact vượt giới hạn 25 MB." }, 413);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_ARTIFACT_BYTES) return json({ error: "Artifact vượt giới hạn 25 MB." }, 413);

  const contentType = (request.headers.get("Content-Type") || "application/octet-stream").slice(0, 160);
  const name = fileName(request.headers.get("X-File-Name"), artifact.name);
  const safeName = name.replace(/[^a-zA-Z0-9._-]+/g, "-");
  const key = `projects/${projectId}/artifacts/${artifactId}/v${artifact.version}/${safeName}`;
  const object = await env.ARTIFACTS.put(key, body, {
    httpMetadata: { contentType, contentDisposition: `attachment; filename="${name}"` },
    customMetadata: { projectId, artifactId, hash: artifact.hash, version: String(artifact.version) },
  });
  if (!object) return json({ error: "Không thể ghi object vào R2." }, 500);

  await env.DB.prepare("UPDATE artifacts SET r2_key=?1, size=?2, content_type=?3 WHERE id=?4 AND project_id=?5")
    .bind(key, body.byteLength, contentType, artifactId, projectId).run();
  return json({ ok: true, r2Key: key, size: body.byteLength }, 201);
}

async function api(request: Request, env: Env) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/health") {
    const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM projects").first<{ count: number }>();
    return json({ ok: true, storage: { d1: true, r2: true }, projects: row?.count ?? 0 });
  }
  if (request.method === "GET" && url.pathname === "/api/projects") {
    return json({ projects: await listProjects(env) });
  }
  if (request.method === "POST" && url.pathname === "/api/projects") {
    if (!sameOriginWrite(request)) return json({ error: "Cross-site write bị từ chối." }, 403);
    const project = await readProject(request);
    await saveProject(env, project);
    return json({ ok: true, id: project.id }, 201);
  }

  const projectMatch = url.pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (projectMatch && request.method === "PUT") {
    if (!sameOriginWrite(request)) return json({ error: "Cross-site write bị từ chối." }, 403);
    const pathId = validId(decodeURIComponent(projectMatch[1]), "Project ID");
    const project = await readProject(request);
    if (project.id !== pathId) return json({ error: "Project ID không khớp URL." }, 409);
    await saveProject(env, project);
    return json({ ok: true, id: project.id });
  }

  const artifactMatch = url.pathname.match(/^\/api\/projects\/([^/]+)\/artifacts\/([^/]+)\/content$/);
  if (artifactMatch) {
    const projectId = validId(decodeURIComponent(artifactMatch[1]), "Project ID");
    const artifactId = validId(decodeURIComponent(artifactMatch[2]), "Artifact ID");
    return artifactContent(request, env, projectId, artifactId);
  }
  return json({ error: "API route không tồn tại." }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await api(request, env);
    } catch (error) {
      console.error("API error", error);
      if (error instanceof SyntaxError) return json({ error: "JSON không hợp lệ." }, 400);
      if (error instanceof Error && /không hợp lệ|vượt giới hạn/.test(error.message)) return json({ error: error.message }, 400);
      return json({ error: "Lỗi lưu trữ Cloudflare." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
