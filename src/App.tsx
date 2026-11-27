import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive, Bot, BrainCircuit, Building2, Check, CircleAlert, Clock3, Database, Download,
  FileText, FolderGit2, GitBranch, KeyRound, Menu, Network, Plus, Radio, Search, ShieldCheck,
  Sparkles, Users, Wrench, X,
} from "lucide-react";
import { fetchArtifactContent, fetchProjects, saveProject, uploadArtifactContent } from "./cloud";
import { OfficeScene3D } from "./OfficeScene3D";
import type { Artifact, ArtifactKind, Project } from "./types";
import { approvePhase, createPhases, type Phase, type PhaseKey } from "./workflow";

type AgentStatus = "WORKING" | "COLLABORATING" | "REVIEWING" | "IDLE";
type CloudStatus = "checking" | "connected" | "offline";
interface AgentProfile {
  id: string; name: string; role: string; department: string; specialty: string;
  memory: string; tools: string[]; collaborates: string[];
}

const agents: AgentProfile[] = [
  { id: "intake", name: "Linh", role: "Intake Analyst", department: "reception", specialty: "Chuẩn hóa yêu cầu và ràng buộc đầu vào", memory: "Theo phạm vi dự án", tools: ["read_artifact", "classify"], collaborates: ["research", "business"] },
  { id: "research", name: "Minh", role: "Research Lead", department: "research", specialty: "Nghiên cứu có nguồn và kiểm chứng bằng chứng", memory: "Nguồn và phát hiện đã xác minh", tools: ["research_web", "read_artifact"], collaborates: ["business", "cost"] },
  { id: "business", name: "An", role: "Business Analyst", department: "research", specialty: "Mô hình hóa nghiệp vụ và yêu cầu", memory: "Quy tắc nghiệp vụ đã duyệt", tools: ["calculate", "read_artifact"], collaborates: ["research", "proposal"] },
  { id: "cost", name: "Khoa", role: "Cost Analyst", department: "research", specialty: "Chi phí, lợi ích và giả định đo lường", memory: "Giả định có nguồn", tools: ["calculate", "create_xlsx"], collaborates: ["proposal", "data"] },
  { id: "proposal", name: "Vy", role: "Proposal Specialist", department: "studio", specialty: "Storyline và phương án trình duyệt", memory: "Phiên bản đề xuất", tools: ["create_pptx", "read_artifact"], collaborates: ["designer", "reviewer"] },
  { id: "designer", name: "Hà", role: "PowerPoint Designer", department: "studio", specialty: "Slide plan, biểu đồ và tài liệu trình bày", memory: "Template và tiêu chí trình bày", tools: ["create_pptx", "preview_slides"], collaborates: ["proposal", "reviewer"] },
  { id: "reviewer", name: "Sơn", role: "Executive Reviewer", department: "boardroom", specialty: "Phản biện và quyết định cổng phê duyệt", memory: "Lịch sử quyết định", tools: ["read_artifact", "approve"], collaborates: ["proposal", "architect"] },
  { id: "architect", name: "Nam", role: "Solution Architect", department: "build", specialty: "Kiến trúc, API và hợp đồng dữ liệu", memory: "ADR và constraint đã duyệt", tools: ["inspect_repo", "create_docx"], collaborates: ["developer", "security"] },
  { id: "developer", name: "Phúc", role: "Developer", department: "build", specialty: "Patch mã nguồn trong phạm vi đã duyệt", memory: "Bài học từ diff và test", tools: ["inspect_repo", "code_patch", "run_tests"], collaborates: ["architect", "qa"] },
  { id: "qa", name: "Mai", role: "QA Engineer", department: "quality", specialty: "Test plan, regression và bằng chứng nghiệm thu", memory: "Test case đã xác minh", tools: ["run_tests", "browser_test"], collaborates: ["developer", "security"] },
  { id: "security", name: "Bảo", role: "Security Reviewer", department: "quality", specialty: "Threat review, quyền và policy", memory: "Finding và exception đã duyệt", tools: ["inspect_repo", "security_scan"], collaborates: ["architect", "qa"] },
  { id: "document", name: "Lan", role: "Document Specialist", department: "studio", specialty: "DOCX có cấu trúc và changelog", memory: "Requirement ID và phiên bản", tools: ["create_docx", "read_artifact"], collaborates: ["architect", "proposal"] },
  { id: "data", name: "Đức", role: "Data Analyst", department: "research", specialty: "KPI, dữ liệu gốc và phép đo hiệu quả", memory: "Định nghĩa kỳ đo", tools: ["calculate", "create_xlsx"], collaborates: ["cost", "kaizen"] },
  { id: "release", name: "Tú", role: "Release Engineer", department: "build", specialty: "Build manifest, commit và rollout", memory: "Build hash và môi trường", tools: ["build_run", "artifact_upload"], collaborates: ["developer", "qa"] },
  { id: "kaizen", name: "Quân", role: "Kaizen Analyst", department: "operations", specialty: "So sánh trước sau và lesson learned", memory: "KPI đã đo thực tế", tools: ["calculate", "create_xlsx"], collaborates: ["data", "auditor"] },
  { id: "auditor", name: "Nhi", role: "Auditor", department: "operations", specialty: "Đối soát trạng thái, bằng chứng và quyền", memory: "Audit trail bất biến", tools: ["read_audit", "read_artifact"], collaborates: ["reviewer", "curator"] },
  { id: "curator", name: "Trí", role: "Knowledge Curator", department: "operations", specialty: "Bài học, ADR và tri thức được duyệt", memory: "Workspace knowledge", tools: ["retrieve_memory", "publish_lesson"], collaborates: ["auditor", "intake"] },
];

const departments = [
  { id: "reception", name: "Khu tiếp nhận", caption: "Yêu cầu và phân luồng" },
  { id: "research", name: "Research Lab", caption: "Bằng chứng và phân tích" },
  { id: "studio", name: "Proposal Studio", caption: "PPTX, DOCX và phương án" },
  { id: "build", name: "Build Lab", caption: "Kiến trúc, code và release" },
  { id: "quality", name: "Quality Gate", caption: "QA, security và nghiệm thu" },
  { id: "boardroom", name: "Phòng phê duyệt", caption: "Human-in-the-loop" },
  { id: "operations", name: "Ops & Memory", caption: "Audit, KPI và tri thức" },
];

const sampleProject: Project = {
  id: "sample-01",
  title: "Rút ngắn thời gian kiểm tra bản build",
  brief: "Dữ liệu mẫu để minh họa workflow. Không đại diện cho kết quả sản xuất.",
  mode: "Full Project",
  status: "WAITING_APPROVAL",
  createdAt: "2026-11-27T15:00:00.000Z",
  phases: createPhases().map((phase, index) => ({ ...phase, state: index < 3 ? "SUCCEEDED" : index === 3 ? "WAITING_APPROVAL" : "PENDING" })),
  artifacts: [{ id: "art-sample", kind: "PPTX", name: "Đề xuất cải tiến (mẫu).pptx", version: 1, hash: "sha256:sample-only", state: "DRAFT" }],
  events: [
    { id: "evt-3", at: "2026-11-27T15:18:00.000Z", text: "Đề xuất v1 đang chờ phê duyệt G1." },
    { id: "evt-2", at: "2026-11-27T15:11:00.000Z", text: "Nghiên cứu đã hoàn tất với dữ liệu mẫu." },
    { id: "evt-1", at: "2026-11-27T15:00:00.000Z", text: "Yêu cầu mẫu được tiếp nhận." },
  ],
};

const nav = [
  ["Văn phòng", Building2], ["Dự án", FolderGit2], ["Phê duyệt", ShieldCheck],
  ["Nhân sự AI", Users], ["Tài liệu", Archive], ["Cấu hình", Bot],
] as const;

const phaseStateLabel: Record<Phase["state"], string> = {
  PENDING: "Chưa bắt đầu", RUNNING: "Đang thực hiện", WAITING_APPROVAL: "Chờ phê duyệt",
  SUCCEEDED: "Hoàn tất", BLOCKED: "Bị chặn",
};

function uid(prefix: string) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; }
function shortHash(input: string) {
  let hash = 2166136261;
  for (const char of input) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `sha256:${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
function stamp() { return new Date().toISOString(); }
function formatTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
}

async function deliverArtifact(project: Project, kind: ArtifactKind, blob: Blob, name: string) {
  const artifact = [...project.artifacts].reverse().find((item) => item.kind === kind);
  let stored = false;
  if (artifact) {
    try {
      await uploadArtifactContent(project, artifact, blob, name);
      stored = true;
    } catch (error) {
      console.warn("Không thể lưu artifact lên R2", error);
    }
  }
  downloadBlob(blob, name);
  return stored;
}

async function existingArtifact(project: Project, kind: ArtifactKind) {
  const artifact = [...project.artifacts].reverse().find((item) => item.kind === kind && item.r2Key);
  if (!artifact) return false;
  try {
    const blob = await fetchArtifactContent(project.id, artifact.id);
    downloadBlob(blob, artifact.name);
    return true;
  } catch (error) {
    console.warn("Không thể đọc artifact từ R2, sẽ tạo lại local", error);
    return false;
  }
}

async function downloadDocx(project: Project) {
  if (await existingArtifact(project, "DOCX")) return true;
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const doc = new Document({ sections: [{ children: [
    new Paragraph({ text: "Đặc tả giải pháp", heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: project.title, bold: true })] }),
    new Paragraph({ text: project.brief }),
    new Paragraph({ text: "Phạm vi", heading: HeadingLevel.HEADING_1 }),
    new Paragraph({ text: `Chế độ: ${project.mode}. Tài liệu này được tạo từ bản MVP local và cần review trước khi dùng.` }),
    new Paragraph({ text: "Workflow", heading: HeadingLevel.HEADING_1 }),
    ...project.phases.map((phase) => new Paragraph({ text: `${phase.key}. ${phase.title}: ${phaseStateLabel[phase.state]}` })),
  ] }] });
  const blob = await Packer.toBlob(doc);
  return deliverArtifact(project, "DOCX", blob, `${safeName(project.title)}-dac-ta.docx`);
}

async function downloadPptx(project: Project) {
  if (await existingArtifact(project, "PPTX")) return true;
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "AI Innovation Office";
  const slide = pptx.addSlide();
  slide.background = { color: "F5F0EA" };
  slide.addText(project.title, { x: 0.8, y: 0.8, w: 10.8, h: 0.8, fontFace: "Arial", fontSize: 28, bold: true, color: "272220" });
  slide.addText(project.brief, { x: 0.8, y: 1.8, w: 8.8, h: 0.8, fontFace: "Arial", fontSize: 15, color: "514A46", breakLine: false });
  slide.addText("Bản tạo từ MVP local, cần review trước khi trình duyệt.", { x: 0.8, y: 6.7, w: 7, h: 0.3, fontFace: "Arial", fontSize: 10, color: "766D66" });
  const flow = pptx.addSlide();
  flow.background = { color: "F5F0EA" };
  flow.addText("Tiến trình A đến H", { x: 0.8, y: 0.6, w: 5, h: 0.5, fontFace: "Arial", fontSize: 24, bold: true, color: "272220" });
  project.phases.forEach((phase, index) => flow.addText(`${phase.key}  ${phase.title}\n${phaseStateLabel[phase.state]}`, {
    x: 0.8 + (index % 4) * 3.05, y: 1.5 + Math.floor(index / 4) * 2.1, w: 2.65, h: 1.35,
    fontFace: "Arial", fontSize: 14, bold: index === 0, color: "272220", fill: { color: phase.state === "SUCCEEDED" ? "F0B09F" : "FFFFFF" }, margin: 0.18,
  }));
  const name = `${safeName(project.title)}-de-xuat.pptx`;
  const output = await pptx.write({ outputType: "blob" });
  const blob = new Blob([output as BlobPart], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  return deliverArtifact(project, "PPTX", blob, name);
}

function safeName(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase(); }
function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob); link.download = name; link.click(); URL.revokeObjectURL(link.href);
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = localStorage.getItem("aio.projects.v1");
    return saved ? JSON.parse(saved) : [sampleProject];
  });
  const [selectedId, setSelectedId] = useState(() => new URLSearchParams(location.search).get("project") || projects[0]?.id);
  const [activeNav, setActiveNav] = useState("Văn phòng");
  const [selectedAgentId, setSelectedAgentId] = useState("reviewer");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>("checking");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initialProjects = useRef(projects);
  const selected = projects.find((project) => project.id === selectedId) || projects[0];

  useEffect(() => localStorage.setItem("aio.projects.v1", JSON.stringify(projects)), [projects]);
  useEffect(() => {
    const controller = new AbortController();
    void fetchProjects(controller.signal).then(async (remoteProjects) => {
      setCloudStatus("connected");
      if (remoteProjects.length > 0) {
        setProjects(remoteProjects);
        setSelectedId((current) => remoteProjects.some((project) => project.id === current) ? current : remoteProjects[0]?.id);
        return;
      }
      const localProjects = initialProjects.current.filter((project) => !project.id.startsWith("sample"));
      await Promise.all(localProjects.map((project) => saveProject(project)));
    }).catch((error) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.warn("Cloudflare API không khả dụng, tiếp tục bằng local storage", error);
      setCloudStatus("offline");
    });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    if (selectedId) url.searchParams.set("project", selectedId);
    history.replaceState(null, "", url);
  }, [selectedId]);
  useEffect(() => {
    if (dialogOpen) dialogRef.current?.showModal(); else dialogRef.current?.close();
  }, [dialogOpen]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const filtered = useMemo(() => projects.filter((project) => project.title.toLowerCase().includes(search.toLowerCase())), [projects, search]);
  const approvals = projects.flatMap((project) => project.phases.filter((phase) => phase.state === "WAITING_APPROVAL").map((phase) => ({ project, phase })));

  function persistProject(project: Project) {
    void saveProject(project).then(() => setCloudStatus("connected")).catch((error) => {
      console.warn("Không thể đồng bộ dự án lên D1", error);
      setCloudStatus("offline");
      setNotice("Đã lưu trên thiết bị; đồng bộ D1 đang gián đoạn.");
    });
  }

  function updateProject(id: string, updater: (project: Project) => Project) {
    const currentProject = projects.find((project) => project.id === id);
    if (!currentProject) return;
    const nextProject = updater(currentProject);
    setProjects((current) => current.map((project) => project.id === id ? nextProject : project));
    persistProject(nextProject);
  }

  function runNext() {
    if (!selected) return;
    updateProject(selected.id, (project) => {
      const currentIndex = project.phases.findIndex((phase) => phase.state === "RUNNING");
      if (currentIndex < 0) return project;
      const current = project.phases[currentIndex];
      const isGate = current.key === "D" || current.key === "G";
      const nextPhases = project.phases.map((phase, index) => index === currentIndex
        ? { ...phase, state: isGate ? "WAITING_APPROVAL" as const : "SUCCEEDED" as const }
        : index === currentIndex + 1 && !isGate ? { ...phase, state: "RUNNING" as const } : phase);
      const newArtifact: Artifact[] = current.key === "C" ? [{ id: uid("art"), kind: "PPTX", name: "Đề xuất cải tiến.pptx", version: 1, hash: shortHash(project.title + "pptx"), state: "DRAFT" }] :
        current.key === "E" ? [{ id: uid("art"), kind: "DOCX", name: "Đặc tả giải pháp.docx", version: 1, hash: shortHash(project.title + "docx"), state: "DRAFT" }] :
        current.key === "F" ? [{ id: uid("art"), kind: "BUILD", name: "build-manifest.json", version: 1, hash: shortHash(project.title + "build"), state: "DRAFT" }] : [];
      return {
        ...project, phases: nextPhases, artifacts: [...project.artifacts, ...newArtifact],
        status: isGate ? "WAITING_APPROVAL" : current.key === "H" ? "COMPLETED" : "ACTIVE",
        events: [{ id: uid("evt"), at: stamp(), text: isGate ? `${current.title} đang chờ phê duyệt.` : `${current.title} đã hoàn tất.` }, ...project.events],
      };
    });
  }

  function approve(projectId: string, key: PhaseKey) {
    updateProject(projectId, (project) => ({
      ...project, phases: approvePhase(project.phases, key), status: "ACTIVE",
      artifacts: project.artifacts.map((artifact) => ({ ...artifact, state: "APPROVED" })),
      events: [{ id: uid("evt"), at: stamp(), text: `Đã phê duyệt cổng ${key}, gắn với phiên bản artifact hiện tại.` }, ...project.events],
    }));
    setNotice("Phê duyệt đã được ghi vào nhật ký.");
  }

  function createProject(form: FormData) {
    const project: Project = {
      id: uid("prj"), title: String(form.get("title")), brief: String(form.get("brief")), mode: String(form.get("mode")),
      status: "ACTIVE", createdAt: stamp(), phases: createPhases(), artifacts: [],
      events: [{ id: uid("evt"), at: stamp(), text: "Yêu cầu được tiếp nhận và phân công." }],
    };
    setProjects((current) => [project, ...current]); setSelectedId(project.id); setActiveNav("Văn phòng"); setDialogOpen(false);
    persistProject(project);
    setNotice("Dự án đã được tạo. Bước A đang thực hiện.");
  }

  async function downloadArtifact(project: Project, kind: ArtifactKind) {
    setNotice("Đang chuẩn bị và lưu artifact...");
    try {
      const stored = kind === "PPTX" ? await downloadPptx(project) : await downloadDocx(project);
      if (stored) {
        const remoteProjects = await fetchProjects();
        setProjects(remoteProjects);
      }
      setNotice(stored ? "Artifact đã được lưu trên R2 và tải xuống." : "Artifact đã tải xuống; R2 chưa được đồng bộ.");
    } catch (error) {
      console.error("Không thể tạo artifact", error);
      setNotice("Không thể tạo hoặc tải artifact.");
    }
  }

  return <>
    <a className="skip" href="#main">Bỏ qua điều hướng</a>
    <header className="topbar">
      <a className="brand" href="/" aria-label="AI Innovation Office, trang chủ"><span className="brand-mark"><BrainCircuit aria-hidden="true" /></span><span>AI Innovation Office</span></a>
      <nav className={menuOpen ? "nav is-open" : "nav"} aria-label="Điều hướng chính">
        {nav.map(([label, Icon]) => <button type="button" className={activeNav === label ? "nav-link is-active" : "nav-link"} onClick={() => { setActiveNav(label); setMenuOpen(false); }} key={label}><Icon size={18} aria-hidden="true" />{label}{label === "Phê duyệt" && approvals.length > 0 && <span className="count" aria-label={`${approvals.length} mục chờ`}>{approvals.length}</span>}</button>)}
      </nav>
      <div className="top-actions"><button className="icon-button menu-button" type="button" aria-label="Mở điều hướng" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu aria-hidden="true" /></button><button className="button button-primary" type="button" onClick={() => setDialogOpen(true)}><Plus size={18} aria-hidden="true" />Tạo yêu cầu</button></div>
    </header>

    <main id="main" className="workspace">
      <aside className="project-rail" aria-label="Danh sách dự án">
        <div className="rail-head"><div><h1>Dự án</h1><p>{projects.length} hồ sơ local</p></div><button className="icon-button" type="button" aria-label="Tạo dự án" onClick={() => setDialogOpen(true)}><Plus aria-hidden="true" /></button></div>
        <label className="search"><Search size={18} aria-hidden="true" /><span className="visually-hidden">Tìm dự án</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên" /></label>
        <div className="project-list">
          {filtered.length ? filtered.map((project) => <a href={`?project=${project.id}`} className={project.id === selected?.id ? "project-item is-selected" : "project-item"} key={project.id} onClick={(event) => { event.preventDefault(); setSelectedId(project.id); }}><span>{project.title}</span><small>{project.mode}<br />{project.status === "WAITING_APPROVAL" ? "Chờ phê duyệt" : project.status === "COMPLETED" ? "Hoàn tất" : "Đang hoạt động"}</small></a>) : <div className="empty-mini"><p>Không có dự án phù hợp.</p><button type="button" onClick={() => setSearch("")}>Xóa bộ lọc</button></div>}
        </div>
        <div className="config-note"><CircleAlert size={18} aria-hidden="true" /><p><strong>{cloudStatus === "connected" ? "Cloudflare đang kết nối." : cloudStatus === "checking" ? "Đang kiểm tra Cloudflare." : "Đang dùng local fallback."}</strong> {cloudStatus === "connected" ? "D1 lưu dữ liệu và R2 lưu artifact." : "Thay đổi vẫn được giữ trên thiết bị."}</p></div>
      </aside>

      <section className="content">
        {activeNav === "Văn phòng" ? <OfficeView project={selected} cloudStatus={cloudStatus} selectedAgentId={selectedAgentId} onSelectAgent={setSelectedAgentId} onCreate={() => setDialogOpen(true)} /> :
          activeNav === "Phê duyệt" ? <ApprovalView approvals={approvals} onApprove={approve} /> :
          activeNav === "Nhân sự AI" ? <PeopleView /> :
          activeNav === "Tài liệu" ? <DocumentsView projects={projects} /> :
          activeNav === "Cấu hình" ? <ConfigView cloudStatus={cloudStatus} /> :
          selected ? <ProjectView project={selected} onRun={runNext} onApprove={approve} onDownload={downloadArtifact} /> : <EmptyWorkspace onCreate={() => setDialogOpen(true)} />}
      </section>
    </main>

    <dialog ref={dialogRef} className="dialog" onClose={() => setDialogOpen(false)}>
      <form method="dialog" className="dialog-bar"><div><h2>Tạo yêu cầu cải tiến</h2><p>Thông tin này khởi tạo workflow A đến H trên máy hiện tại.</p></div><button className="icon-button" type="button" aria-label="Đóng" onClick={() => setDialogOpen(false)}><X aria-hidden="true" /></button></form>
      <form className="request-form" onSubmit={(event) => { event.preventDefault(); createProject(new FormData(event.currentTarget)); }}>
        <label>Tên yêu cầu <span>Bắt buộc</span><input name="title" required autoFocus autoComplete="off" placeholder="Ví dụ: Chuẩn hóa báo cáo kiểm thử" /></label>
        <label>Mô tả <span>Bắt buộc</span><textarea name="brief" required rows={5} placeholder="Vấn đề hiện tại, kết quả mong muốn và ràng buộc." /></label>
        <label>Chế độ<select name="mode" defaultValue="Full Project"><option>Research</option><option>Proposal</option><option>Documentation</option><option>Development</option><option>Bug Fix</option><option>Audit</option><option>Kaizen</option><option>Full Project</option></select></label>
        <p className="form-help">Không có dữ liệu nào được gửi ra ngoài trong bản local này.</p>
        <div className="dialog-actions"><button className="button button-quiet" type="button" onClick={() => setDialogOpen(false)}>Hủy</button><button className="button button-primary" type="submit"><Sparkles size={18} aria-hidden="true" />Khởi tạo workflow</button></div>
      </form>
    </dialog>
    {notice && <div className="toast" role="status"><Check size={18} aria-hidden="true" />{notice}<button type="button" aria-label="Đóng thông báo" onClick={() => setNotice("")}><X aria-hidden="true" /></button></div>}
  </>;
}

const phaseAgentMap: Record<PhaseKey, string[]> = {
  A: ["intake"], B: ["research", "business", "cost"], C: ["proposal", "designer", "data"],
  D: ["reviewer"], E: ["architect", "document"], F: ["developer", "release"],
  G: ["qa", "security", "reviewer"], H: ["kaizen", "auditor", "curator"],
};

const agentStatusLabel: Record<AgentStatus, string> = {
  WORKING: "Đang làm việc", COLLABORATING: "Đang phối hợp", REVIEWING: "Đang review", IDLE: "Sẵn sàng",
};

function OfficeView({ project, cloudStatus, selectedAgentId, onSelectAgent, onCreate }: {
  project?: Project; cloudStatus: CloudStatus; selectedAgentId: string; onSelectAgent: (id: string) => void; onCreate: () => void;
}) {
  const currentPhase = project?.phases.find((phase) => phase.state === "RUNNING" || phase.state === "WAITING_APPROVAL");
  const activeIds = currentPhase ? phaseAgentMap[currentPhase.key] : [];
  const leadId = activeIds[0];
  const selectedAgent = agents.find((agent) => agent.id === selectedAgentId) || agents[0];
  const statusFor = (agent: AgentProfile): AgentStatus => {
    if (agent.id === leadId) return currentPhase?.state === "WAITING_APPROVAL" ? "REVIEWING" : "WORKING";
    if (activeIds.includes(agent.id)) return "COLLABORATING";
    if (leadId && agents.find((item) => item.id === leadId)?.collaborates.includes(agent.id)) return "COLLABORATING";
    return "IDLE";
  };
  const selectedStatus = statusFor(selectedAgent);
  const selectedCollaborators = selectedAgent.collaborates.map((id) => agents.find((agent) => agent.id === id)).filter(Boolean) as AgentProfile[];
  const currentIndex = currentPhase ? project?.phases.findIndex((phase) => phase.key === currentPhase.key) ?? -1 : -1;
  const handoffPhases = project ? project.phases.slice(Math.max(0, currentIndex - 1), Math.min(project.phases.length, currentIndex + 2)) : [];

  return <div className="office-view">
    <div className="office-head">
      <div>
        <div className="office-kicker"><Radio size={16} aria-hidden="true" /><span>Văn phòng đang hoạt động</span><span className="demo-label">{cloudStatus === "connected" ? "Cloudflare D1 + R2" : cloudStatus === "checking" ? "Đang kết nối" : "Local fallback"}</span></div>
        <h1>AI Workforce Office</h1>
        <p>Quan sát agent đang làm gì, phối hợp với ai và chờ quyết định nào.</p>
      </div>
      <div className="office-actions"><div className="project-context"><span>Dự án đang theo dõi</span><strong>{project?.title || "Chưa có dự án"}</strong></div><button className="button button-primary" type="button" onClick={onCreate}><Plus size={18} aria-hidden="true" />Giao việc mới</button></div>
    </div>

    <OfficeScene3D
      phaseKey={currentPhase?.key}
      isWaitingApproval={currentPhase?.state === "WAITING_APPROVAL"}
      activeAgents={activeIds.length}
      projectTitle={project?.title}
    />

    <div className="office-layout">
      <section className="floorplan" aria-labelledby="floor-title">
        <div className="floor-toolbar"><div><h2 id="floor-title">Sơ đồ văn phòng</h2><p>Chọn một nhân viên AI để xem hồ sơ vận hành.</p></div><div className="presence-legend" aria-label="Chú giải trạng thái"><span><i className="legend-working" />Đang làm</span><span><i className="legend-collab" />Phối hợp</span><span><i className="legend-idle" />Sẵn sàng</span></div></div>
        <div className="room-grid">
          {departments.map((department) => {
            const roomAgents = agents.filter((agent) => agent.department === department.id);
            return <section className={`office-room room-${department.id}`} key={department.id} aria-labelledby={`room-${department.id}`}>
              <div className="room-head"><div><h3 id={`room-${department.id}`}>{department.name}</h3><p>{department.caption}</p></div><span>{roomAgents.length} agent</span></div>
              <div className="room-agents">{roomAgents.map((agent) => {
                const status = statusFor(agent);
                return <button type="button" className={agent.id === selectedAgent.id ? "agent-seat is-selected" : "agent-seat"} data-status={status.toLowerCase()} aria-pressed={agent.id === selectedAgent.id} onClick={() => onSelectAgent(agent.id)} key={agent.id}>
                  <span className="agent-avatar" aria-hidden="true">{agent.name.slice(0, 1)}</span>
                  <span className="agent-seat-copy"><strong>{agent.name}</strong><small>{agent.role}</small></span>
                  <span className="agent-presence">{agentStatusLabel[status]}</span>
                </button>;
              })}</div>
            </section>;
          })}
        </div>
        <div className="handoff-lane">
          <div className="lane-title"><GitBranch size={18} aria-hidden="true" /><div><strong>Handoff đang theo dõi</strong><span>{project ? project.title : "Chưa có dự án"}</span></div></div>
          <ol>{handoffPhases.length ? handoffPhases.map((phase) => <li className={`handoff-${phase.state.toLowerCase()}`} key={phase.key}><span>{phase.key}</span><div><strong>{phase.title}</strong><small>{phaseStateLabel[phase.state]}</small></div></li>) : <li className="handoff-empty"><span>—</span><div><strong>Chưa có handoff</strong><small>Tạo yêu cầu để bắt đầu.</small></div></li>}</ol>
        </div>
      </section>

      <aside className="agent-inspector" aria-labelledby="agent-name">
        <div className="inspector-identity"><span className="inspector-avatar" aria-hidden="true">{selectedAgent.name.slice(0, 1)}</span><div><span className={`status-badge status-${selectedStatus.toLowerCase()}`}>{agentStatusLabel[selectedStatus]}</span><h2 id="agent-name">{selectedAgent.name}</h2><p>{selectedAgent.role}</p></div></div>
        <div className="inspector-block"><span>Nhiệm vụ chuyên môn</span><p>{selectedAgent.specialty}</p></div>
        <dl className="agent-facts"><div><dt>Agent ID</dt><dd>{selectedAgent.id}</dd></div><div><dt>Bộ nhớ</dt><dd>{selectedAgent.memory}</dd></div><div><dt>Nhiệm vụ hiện tại</dt><dd>{selectedStatus === "IDLE" ? "Chờ phân công" : project?.title || "Đang đồng bộ"}</dd></div></dl>
        <div className="inspector-block"><span><Wrench size={16} aria-hidden="true" />Công cụ được cấp</span><div className="tool-list">{selectedAgent.tools.map((tool) => <code key={tool}>{tool}</code>)}</div></div>
        <div className="inspector-block"><span><Network size={16} aria-hidden="true" />Phối hợp thường xuyên</span><div className="collaborator-list">{selectedCollaborators.map((agent) => <button type="button" onClick={() => onSelectAgent(agent.id)} key={agent.id}><span>{agent.name.slice(0, 1)}</span><div><strong>{agent.name}</strong><small>{agent.role}</small></div></button>)}</div></div>
        <div className="memory-policy"><Database size={18} aria-hidden="true" /><p><strong>Memory có phạm vi.</strong> Agent chỉ truy xuất tri thức của workspace và project được cấp quyền.</p></div>
      </aside>
    </div>
  </div>;
}

function ProjectView({ project, onRun, onApprove, onDownload }: { project: Project; onRun: () => void; onApprove: (id: string, key: PhaseKey) => void; onDownload: (project: Project, kind: ArtifactKind) => void }) {
  const current = project.phases.find((phase) => phase.state === "RUNNING" || phase.state === "WAITING_APPROVAL");
  const completed = project.phases.filter((phase) => phase.state === "SUCCEEDED").length;
  return <>
    <div className="content-head"><div><div className="breadcrumbs"><span>Dự án</span><span>{project.id.startsWith("sample") ? "Dữ liệu mẫu" : project.mode}</span></div><h2>{project.title}</h2><p>{project.brief}</p></div><div className="head-actions">{current?.state === "WAITING_APPROVAL" ? <button className="button button-primary" type="button" onClick={() => onApprove(project.id, current.key)}><ShieldCheck size={18} aria-hidden="true" />Phê duyệt {current.key}</button> : <button className="button button-primary" type="button" disabled={!current} onClick={onRun}>{current ? `Hoàn tất bước ${current.key}` : "Đã hoàn tất"}</button>}</div></div>
    <div className="status-strip" aria-label="Tình trạng dự án"><div><span>Tiến độ</span><strong>{completed} / {project.phases.length} bước</strong></div><div><span>Trạng thái</span><strong>{project.status === "WAITING_APPROVAL" ? "Chờ phê duyệt" : project.status === "COMPLETED" ? "Hoàn tất" : "Đang hoạt động"}</strong></div><div><span>Khởi tạo</span><strong>{formatTime(project.createdAt)}</strong></div><div><span>Chế độ</span><strong>{project.mode}</strong></div></div>
    <div className="main-grid">
      <section className="workflow-panel" aria-labelledby="workflow-title"><div className="panel-head"><div><h3 id="workflow-title">Workflow A đến H</h3><p>Mỗi bước phản ánh trạng thái thực, không dùng phần trăm ngẫu nhiên.</p></div><span className="live-state">{current ? phaseStateLabel[current.state] : "Đã hoàn tất"}</span></div>
        <ol className="workflow-list">{project.phases.map((phase) => <li className={`phase phase-${phase.state.toLowerCase()}`} key={phase.key}><span className="phase-key">{phase.key}</span><div><strong>{phase.title}</strong><small>{phase.owner}</small></div><span className="phase-state">{phaseStateLabel[phase.state]}</span></li>)}</ol>
      </section>
      <div className="right-column">
        <section className="artifacts-panel" aria-labelledby="artifact-title"><div className="panel-head"><div><h3 id="artifact-title">Artifacts</h3><p>Phiên bản bất biến, gắn hash và trạng thái review.</p></div><FileText size={20} aria-hidden="true" /></div>
          {project.artifacts.length ? <div className="artifact-list">{project.artifacts.map((artifact) => <article className="artifact" key={artifact.id}><div><strong>{artifact.name}</strong><span>v{artifact.version} · {artifact.hash}{artifact.r2Key ? " · R2" : ""}</span></div><div><span className={artifact.state === "APPROVED" ? "artifact-state is-approved" : "artifact-state"}>{artifact.state === "APPROVED" ? "Đã duyệt" : "Bản nháp"}</span>{artifact.kind !== "BUILD" && <button className="icon-button" type="button" aria-label={`Tải ${artifact.name}`} onClick={() => onDownload(project, artifact.kind)}><Download aria-hidden="true" /></button>}</div></article>)}</div> : <div className="empty-state"><FileText aria-hidden="true" /><strong>Chưa có artifact</strong><p>Hoàn tất bước C để tạo PPTX đầu tiên.</p></div>}
        </section>
        <section className="activity-panel" aria-labelledby="activity-title"><div className="panel-head"><div><h3 id="activity-title">Nhật ký quyết định</h3><p>Sự kiện được lưu theo thứ tự thời gian.</p></div><Clock3 size={20} aria-hidden="true" /></div><ul className="event-list">{project.events.map((event) => <li key={event.id}><time dateTime={event.at}>{formatTime(event.at)}</time><p>{event.text}</p></li>)}</ul></section>
      </div>
    </div>
  </>;
}

function ApprovalView({ approvals, onApprove }: { approvals: { project: Project; phase: Phase }[]; onApprove: (id: string, key: PhaseKey) => void }) {
  return <><div className="content-head"><div><h2>Hàng chờ phê duyệt</h2><p>Mỗi quyết định gắn với phiên bản artifact và được ghi vào audit log.</p></div></div>{approvals.length ? <div className="approval-table" role="table" aria-label="Danh sách chờ phê duyệt"><div className="table-row table-head" role="row"><span>Dự án</span><span>Cổng</span><span>Artifact</span><span>Hành động</span></div>{approvals.map(({ project, phase }) => <div className="table-row" role="row" key={`${project.id}-${phase.key}`}><strong>{project.title}</strong><span>{phase.key} · {phase.title}</span><span>{project.artifacts.at(-1)?.hash || "Chưa có"}</span><button className="button button-primary button-small" type="button" onClick={() => onApprove(project.id, phase.key)}>Phê duyệt</button></div>)}</div> : <div className="large-empty"><ShieldCheck aria-hidden="true" /><h3>Không có hồ sơ chờ duyệt</h3><p>Hồ sơ sẽ xuất hiện khi workflow đến cổng G1 hoặc G2.</p></div>}</>;
}

function PeopleView() { return <><div className="content-head"><div><h2>Nhân sự AI</h2><p>17 hồ sơ vai trò chuẩn, mỗi agent có nhiệm vụ, memory scope và tool allowlist riêng.</p></div></div><div className="people-list">{agents.map((agent, index) => <div className="person" key={agent.id}><span className="person-id">{String(index + 1).padStart(2, "0")}</span><div><strong>{agent.name}, {agent.role}</strong><small>{agent.specialty}</small></div><span className="idle">{agent.tools.length} công cụ</span></div>)}</div></> }
function DocumentsView({ projects }: { projects: Project[] }) {
  const artifacts = projects.flatMap((project) => project.artifacts.map((artifact) => ({ project, artifact })));
  return <><div className="content-head"><div><h2>Thư viện tài liệu</h2><p>Artifact local theo dự án, phiên bản và hash.</p></div></div>{artifacts.length ? <div className="approval-table" role="table" aria-label="Thư viện tài liệu"><div className="table-row table-head" role="row"><span>Tài liệu</span><span>Loại</span><span>Dự án</span><span>Trạng thái</span></div>{artifacts.map(({ project, artifact }) => <div className="table-row" role="row" key={artifact.id}><strong>{artifact.name}</strong><span>{artifact.kind}, v{artifact.version}</span><span>{project.title}</span><span>{artifact.state === "APPROVED" ? "Đã duyệt" : "Bản nháp"}</span></div>)}</div> : <div className="large-empty"><Archive aria-hidden="true" /><h3>Chưa có tài liệu</h3><p>Hoàn tất bước C hoặc E để tạo artifact.</p></div>}</>;
}
function ConfigView({ cloudStatus }: { cloudStatus: CloudStatus }) {
  return <><div className="content-head"><div><h2>Cấu hình tích hợp</h2><p>Trạng thái phản ánh kết nối thực; không giả lập dịch vụ chưa được cấp quyền.</p></div></div><div className="config-list"><ConfigRow name="Cloudflare D1 + R2" detail={cloudStatus === "connected" ? "Dữ liệu dự án lưu trong D1; nội dung artifact lưu trong R2." : "Không truy cập được API, ứng dụng đang giữ dữ liệu trên thiết bị."} status={cloudStatus === "connected" ? "Đã kết nối" : cloudStatus === "checking" ? "Đang kiểm tra" : "Local fallback"} /><ConfigRow name="AI provider" detail="Cần API key và model alias phía máy chủ" /><ConfigRow name="GitHub" detail="Cần GitHub App với quyền tối thiểu cho tự động hóa runtime" /><ConfigRow name="Execution Agent" detail="Cần service token, device ID và máy chạy được IT cho phép" /></div></>;
}
function ConfigRow({ name, detail, status = "Chưa cấu hình" }: { name: string; detail: string; status?: string }) { return <div className="config-row"><KeyRound aria-hidden="true" /><div><strong>{name}</strong><p>{detail}</p></div><span>{status}</span></div>; }
function EmptyWorkspace({ onCreate }: { onCreate: () => void }) { return <div className="large-empty"><FolderGit2 aria-hidden="true" /><h2>Chưa có dự án</h2><p>Tạo yêu cầu đầu tiên để khởi động workflow A đến H.</p><button className="button button-primary" type="button" onClick={onCreate}>Tạo yêu cầu</button></div>; }
