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
  version: '1.1.2',
  updatedAt: '2026-12-03',
  changelog: [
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
