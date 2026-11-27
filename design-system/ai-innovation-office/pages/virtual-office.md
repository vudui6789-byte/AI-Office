# Virtual Office override

Trang này thay thế visual direction cũ của dashboard khi xây màn hình `Văn phòng`.

## Product idea

Không mô phỏng văn phòng để trang trí. Không gian là giao diện vận hành: người dùng phải thấy agent nào đang làm việc, đang phối hợp với ai, dùng bộ nhớ và công cụ nào, và đang chờ quyết định nào.

## Visual system

- Nền midnight navy; surface tăng sáng theo đúng một thang độ sâu.
- Teal biểu thị agent đang làm việc và primary action.
- Amber biểu thị phối hợp; coral biểu thị review/phê duyệt; neutral biểu thị sẵn sàng.
- Không dùng “AI purple”, glow trang trí, avatar người giả hoặc emoji. 3D chỉ dùng cho digital twin vận hành, không thay thế dữ liệu và thao tác 2D.
- General Sans cho giao diện; Geist Mono chỉ dùng cho ID, hash, tool name và số liệu kỹ thuật.
- Room và agent dùng đường biên rõ, góc 6–12 px, không xếp card lồng quá hai tầng.

## Information architecture

1. Project rail: chọn ngữ cảnh dự án trên desktop.
2. Office map: 7 phòng ban, 17 agent và presence state.
3. Agent inspector: chức vụ, nhiệm vụ, memory scope, tool allowlist và collaborators.
4. Handoff lane: phase trước, hiện tại và kế tiếp trong workflow A đến H.
5. Operations screens: dự án, phê duyệt, tài liệu và cấu hình giữ nguyên dữ liệu thật.

## Interaction rules

- Chọn agent là thao tác tần suất cao, đổi trạng thái ngay, không chạy entrance animation.
- Hover chỉ hoạt động với pointer chính xác. Touch dùng `:active` và target tối thiểu 44 px.
- Chỉ animate `transform`, `opacity` hoặc màu với token 120–220 ms.
- Không pulse status, không animate số liệu, không scroll reveal trong app vận hành.
- Reduced motion phải giữ nguyên nội dung và trạng thái.

## Digital twin 3D

- Camera isometric, ánh sáng và fog tạo chiều sâu; không dùng post-processing nặng.
- Chuyển động phải mang nghĩa: agent đang xử lý và courier thể hiện tuyến handoff giữa phase trước, hiện tại và kế tiếp.
- Có nút pause; tự dừng khi ra khỏi viewport, tab bị ẩn hoặc `prefers-reduced-motion: reduce`.
- Three.js tải tách chunk, giới hạn drawing buffer/DPR trên mobile và giải phóng geometry, material, renderer khi unmount.
- Canvas là lớp trình bày `aria-hidden`; office map 2D bên dưới là nguồn thông tin và thao tác accessible, đồng thời là fallback WebGL.

## Responsive rules

- Từ 960 px trở xuống: inspector chuyển xuống dưới office map.
- Từ 640 px trở xuống: ẩn project rail, dùng project context trong header; phòng ban xếp một cột.
- Không truncate tên hoặc vai trò cần nhận diện; chuỗi kỹ thuật dùng `overflow-wrap: anywhere`.
- Safe area, 16 px input, `dvh`, touch-action và tap-highlight phải phù hợp mobile web.

## Accessibility and trust

- Focus-visible luôn hiện; icon-only control có accessible name.
- Màu không phải tín hiệu duy nhất: mọi trạng thái có nhãn chữ.
- Memory scope, permission và human approval phải hiển thị rõ; không giả kết quả AI hoặc kết nối chưa cấu hình.
- Kiểm tra ở 390, 768, 1024 và 1440 px; axe không có violation trước khi bàn giao.
