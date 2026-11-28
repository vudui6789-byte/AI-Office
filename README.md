# AI Office — Digital Workforce

MVP local theo đặc tả `AI_Innovation_Office_Dac_ta_Build_Deploy.docx`.

## Chạy local

```bash
npm install
npm run dev
```

Chạy đầy đủ Worker + D1 + R2 local:

```bash
npm run db:migrate:local
npm run dev:cloudflare
```

## Cloudflare

- Worker: `ai-office`
- Production: https://ai-office.vudui6789.workers.dev
- D1 binding: `DB` → `ai-office-db`
- R2 binding: `ARTIFACTS` → `ai-office-artifacts`
- Static assets và React SPA được phục vụ từ cùng Worker; `/api/*` đi qua Worker trước.
- D1 lưu project, phase, artifact metadata và audit event. R2 lưu nội dung DOCX/PPTX theo project, artifact ID và version.

Triển khai migration và ứng dụng:

```bash
npm run db:migrate:remote
npm run deploy
```

`wrangler.jsonc` chứa resource ID không bí mật. OAuth token và secret Cloudflare không được commit vào repository.

## Đã có

- Virtual Office gồm 5 khu chức năng và 5 nhân viên AI có vai trò, nhiệm vụ, nền tảng vận hành, memory scope, tool allowlist và mạng phối hợp.
- Excel Pro xử lý Excel bằng Codex; Slide Studio xử lý PowerPoint bằng Codex; Insight giải đáp và tìm kiếm bằng ChatGPT; Dev Forge phát triển phần mềm bằng Codex; Muse sản xuất video bằng Muse AI.
- Digital twin 3D bằng Three.js: camera isometric, ánh sáng điện ảnh, fog chiều sâu, agent presence và tuyến handoff chuyển động theo phase thật.
- Trạng thái nhân viên AI được suy ra từ phase dự án; office map và hàng handoff phản ánh workflow hiện tại.
- Tiếp nhận yêu cầu, đồng bộ D1 và giữ local storage làm fallback khi mất mạng.
- Workflow A đến H với cổng phê duyệt D và G.
- Registry 5 vai trò chuyên sâu, audit log, artifact version/hash.
- Tạo PPTX/DOCX thật, lưu nội dung vào R2 và tải lại từ R2.
- Responsive từ 360 px, focus keyboard, nút tạm dừng chuyển động, reduced-motion và fallback 2D khi WebGL không khả dụng.

Three.js được tải bằng dynamic import chỉ khi màn hình Văn phòng khởi tạo. Vòng render tự dừng khi scene ra khỏi viewport, tab bị ẩn, người dùng bấm tạm dừng hoặc hệ điều hành bật giảm chuyển động.

## Chưa cấu hình

- AI provider, GitHub App, executor Node và sandbox build.
- Cloudflare Access, custom domain và policy production.

Không dùng dữ liệu nhạy cảm trước khi bật Cloudflare Access, hoàn tất policy, quét file và phân quyền production. Kiểm tra same-origin trong Worker chỉ là lớp chống cross-site cơ bản, không thay thế xác thực người dùng.
