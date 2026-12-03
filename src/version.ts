export interface VersionChangelogEntry {
  version: string;
  updatedAt: string;
  changes: string[];
}

export interface AppVersionMeta {
  version: string;
  updatedAt: string;
  changelog: VersionChangelogEntry[];
}

export const APP_VERSION_META: AppVersionMeta = {
  version: '1.3.6',
  updatedAt: '2026-12-03',
  changelog: [
    {
      version: '1.3.6',
      updatedAt: '2026-12-03',
      changes: [
        'Trên thiết bị di động, tự động đóng ngay ô hồ sơ thành viên khi bấm chuyển sang xem chùa hoặc mở trang/bảng thông tin khác để tối ưu không gian hiển thị.',
      ],
    },
    {
      version: '1.3.5',
      updatedAt: '2026-12-03',
      changes: [
        'Tô nền và viền nhấn rõ ràng cho vùng menu con và submenu khi mở rộng trong thanh công cụ bên trái, giúp dễ quan sát và phân biệt nhanh các nhóm công cụ.',
      ],
    },
    {
      version: '1.3.4',
      updatedAt: '2026-12-03',
      changes: [
        'Di chuyển hai mục "Tô màu theo" và "Kích thước thẻ" từ menu Trực quan hóa sang menu Sơ đồ cây, đặt phía trên mục "Gom nhóm khi vượt".',
      ],
    },
    {
      version: '1.3.3',
      updatedAt: '2026-12-03',
      changes: [
        'Sắp xếp toàn bộ cụm nút menu, quay lại, tên dòng và các icon tìm kiếm, tạo nhanh, xuất cây nằm gọn trên cùng một dòng trên mọi thiết bị.',
        'Trên thiết bị di động, bấm icon tìm kiếm sẽ mở rộng thanh nhập tìm kiếm xuống dòng thứ 2 để giữ nguyên cấu trúc thanh tiêu đề.',
      ],
    },
    {
      version: '1.3.2',
      updatedAt: '2026-12-03',
      changes: [
        'Tinh chỉnh nút tìm kiếm bung mượt thành thanh nhập nền trắng có nút đóng (×), thêm nút Xuất cây ngay sau nút (+) và thu gọn nút quay lại các dòng thành biểu tượng mũi tên.',
        'Loại bỏ cụm hiển thị phiên bản dưới tiêu đề Các dòng truyền thừa ở cửa sổ chính.',
      ],
    },
    {
      version: '1.3.1',
      updatedAt: '2026-12-03',
      changes: [
        'Thu gọn thanh tìm kiếm ở cửa sổ cây thành nút biểu tượng kính lúp và giữ nguyên toàn bộ thao tác tìm kiếm, lọc danh mục và phím tắt.',
      ],
    },
    {
      version: '1.3.0',
      updatedAt: '2026-12-03',
      changes: [
        'Thay nút thêm thành viên ở góc phải cửa sổ cây bằng nút tròn viền đỏ (+) mở menu tỏa tròn 3 tác vụ nhanh: Thêm thành viên, Thêm thông tin và Thêm ghi chú.',
      ],
    },
    {
      version: '1.2.1',
      updatedAt: '2026-12-03',
      changes: [
        'Sửa lỗi khởi tạo biến bộ lọc đời/nhánh trước khi đồng bộ trạng thái thanh công cụ đáy màn hình.',
      ],
    },
    {
      version: '1.2.0',
      updatedAt: '2026-12-03',
      changes: [
        'Thêm nút thu gọn/mở rộng cho thanh bộ lọc (Từ đời, Đến đời, Từ nhánh) và thống kê ở đáy màn hình với hiệu ứng trượt mượt mà.',
        'Mặc định thu gọn thanh bộ lọc sát mép dưới để mở rộng tối đa không gian xem sơ đồ và giữ nguyên trạng thái lọc khi ẩn/hiện.',
      ],
    },
    {
      version: '1.1.3',
      updatedAt: '2026-12-03',
      changes: [
        'Mặc định ẩn Chú giải và Mini map để không gian quan sát sơ đồ rộng thoáng hơn.',
        'Khi đóng hoặc ở trạng thái mặc định, hai nút Chú giải và Mini map tự động gài sát hai mép trái, phải màn hình, dễ nhận diện và bấm mở lại.',
      ],
    },
    {
      version: '1.1.2',
      updatedAt: '2026-12-03',
      changes: [
        'Thiết lập hệ thống quản lý phiên bản tập trung theo chuẩn Semantic Versioning từ nguồn duy nhất src/version.ts.',
        'Hiển thị số phiên bản gọn nhẹ, đồng bộ tông màu và cập nhật tự động trên giao diện.',
      ],
    },
    {
      version: '1.1.1',
      updatedAt: '2026-12-03',
      changes: [
        'Thêm băng chuyền cuộn/kéo ngang danh sách ô truyền thừa ở màn hình chính và hiển thị thời gian tạo ở góc trên phải mỗi ô.',
        'Sắp xếp lại cụm nút thao tác trên thẻ dòng truyền thừa, tối ưu tiêu đề một dòng trên thiết bị di động.',
        'Bổ sung chân trang hiển thị liên hệ góp ý và lịch sử thay đổi trên cùng một hàng.',
      ],
    },
    {
      version: '1.1.0',
      updatedAt: '2026-12-02',
      changes: [
        'Chuyển sang bố cục hai cửa sổ gọn nhẹ: danh sách dòng truyền thừa và không gian sơ đồ cây.',
        'Đưa nhóm công cụ vào thanh bên trái thu gọn mặc định và cụm lọc đời/nhánh xuống thanh dưới cùng.',
        'Tách nhóm Dạng cây và Danh mục (Chùa, Tịnh thất, Quê quán, Cộng trú, Trụ trì) trong Trực quan hóa.',
      ],
    },
    {
      version: '1.0.0',
      updatedAt: '2026-12-01',
      changes: [
        'Ra mắt công cụ biên tập, quản lý, tra cứu, trình chiếu và xuất bản cây truyền thừa tông môn.',
      ],
    },
  ],
};
