# AI Innovation Office

MVP local theo đặc tả `AI_Innovation_Office_Dac_ta_Build_Deploy.docx`.

## Chạy local

```bash
npm install
npm run dev
```

## Đã có

- Virtual Office gồm 7 khu chức năng và 17 AI Agent có vai trò, nhiệm vụ, memory scope, tool allowlist và mạng phối hợp.
- Digital twin 3D bằng Three.js: camera isometric, ánh sáng điện ảnh, fog chiều sâu, agent presence và tuyến handoff chuyển động theo phase thật.
- Trạng thái nhân viên AI được suy ra từ phase dự án; office map và hàng handoff phản ánh workflow hiện tại.
- Tiếp nhận yêu cầu và lưu bền vững trong trình duyệt.
- Workflow A đến H với cổng phê duyệt D và G.
- Registry 17 vai trò, audit log, artifact version/hash.
- Tạo và tải PPTX/DOCX thật từ dữ liệu dự án.
- Responsive từ 360 px, focus keyboard, nút tạm dừng chuyển động, reduced-motion và fallback 2D khi WebGL không khả dụng.

Three.js được tải bằng dynamic import chỉ khi màn hình Văn phòng khởi tạo. Vòng render tự dừng khi scene ra khỏi viewport, tab bị ẩn, người dùng bấm tạm dừng hoặc hệ điều hành bật giảm chuyển động.

## Chưa cấu hình

- Cloudflare Worker, D1, R2, Workflows và Access.
- AI provider, GitHub App, executor Node và sandbox build.
- Domain, database ID, bucket, secrets và production deployment.

Không dùng bản local này cho dữ liệu thật trước khi hoàn tất quyền truy cập, lưu trữ, quét file và policy theo đặc tả.
