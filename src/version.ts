export interface VersionChangelogEntry {
  version: string;
  updatedAt: string;
  headline?: string;
  changes: string[];
}

export interface AppVersionMeta {
  version: string;
  updatedAt: string;
  changelog: VersionChangelogEntry[];
}

export const APP_VERSION_META: AppVersionMeta = {
  version: '1.5.0',
  updatedAt: '2026-12-07',
  changelog: [
    {
      version: '1.5.0',
      updatedAt: '2026-12-07',
      headline: 'Mạng lưới Truyền thừa, Ebook & Hệ phả',
      changes: [
        'Mạng lưới Truyền thừa (D3): Bổ sung chế độ trực quan hóa mật độ liên kết giữa các chùa và các dòng truyền thừa (đồ thị lực D3 kèm đường đồng mức mật độ và Ma trận mật độ), hỗ trợ lọc theo dòng/nhánh, bật đường truyền thừa chéo và bảng chi tiết.',
        'Ebook ấn bản sách & biên tập trực tiếp: Bổ sung trình đọc Ebook lật trang đôi khổ A4/A5 đóng sách kèm tùy chỉnh bìa, mục lục theo thế hệ/thập kỷ/chùa, văn bản căn đều giữ ngắt đoạn, thanh công cụ gọn nhẹ và chỉnh sửa/thêm/ẩn/xóa đối tượng trực tiếp.',
        'Bảng Nhánh & Hệ phả: Gom nhóm menu Bảng (Bảng thành viên, Nhánh, Hệ phả, Kiểm tra & duyệt hồ sơ, Thống kê & Nghiên cứu); trình bày hồ sơ chi tiết theo nhánh hoặc toàn hệ phả và hỗ trợ xuất In / PDF / HTML / Markdown.',
        'Tối ưu hiển thị & đồng bộ ngoại tuyến: Cân đối thanh công cụ trên từng kích thước thiết bị, chuẩn hóa đối chiếu tên chùa không dấu/bỏ tiền tố trong mạng lưới và bổ sung tài nguyên mới vào bộ nhớ đệm Service Worker.',
      ],
    },
    {
      version: '1.4.0',
      updatedAt: '2026-12-06',
      headline: 'PWA ngoại tuyến, Chia sẻ & Thống kê',
      changes: [
        'PWA đầy đủ (cài lên màn hình chính & ngoại tuyến): Bổ sung Web App Manifest (icon 192/512, maskable có vùng an toàn và apple-touch-icon 180×180), Service Worker bộ nhớ đệm theo phiên bản, chỉ báo khi mất mạng, nút cài ứng dụng ngay trong giao diện (kèm hướng dẫn Safari iOS) và banner thông báo cập nhật phiên bản mới có kiểm soát.',
        'Chế độ chỉ xem công khai: Hộp thoại chia sẻ mới cho phép tạo đường dẫn nén (#public=...) hoặc xuất file HTML tĩnh chỉ xem cho toàn dòng hoặc một nhánh cụ thể, ẩn toàn bộ công cụ biên tập/sao lưu và tùy chọn ẩn ghi chú nội bộ, thông tin kiểm duyệt hay thế danh khi chia sẻ với tăng đoàn và đệ tử.',
        'Thống kê & Nghiên cứu: Bổ sung trang phân tích chuyên sâu gồm biểu đồ số đệ tử theo đời, tuổi thọ & hạ lạp trung bình theo thời kỳ, bản đồ phân bố địa lý ngoại tuyến theo giai đoạn (kết hợp tọa độ chùa/quê và hướng lan tỏa thầy–trò), phát hiện 5 nhóm “nhánh đứt quãng” cần tìm tư liệu và xuất báo cáo Markdown / In.',
        'Quy trình kiểm chứng tư liệu: Bổ sung trạng thái duyệt (Nháp / Đã đối chiếu / Đã xác nhận), người duyệt, ngày duyệt, ghi chú và lịch sử duyệt cho từng hồ sơ; hỗ trợ duyệt nhanh 1 chạm ngay trên thẻ hồ sơ và bảng Kiểm tra hồ sơ, lọc ở thanh đáy và đồng bộ trong xuất JSON/CSV.',
      ],
    },
    {
      version: '1.3.14',
      updatedAt: '2026-12-05',
      changes: [
        'Tra cứu tháng nhuần Âm lịch (Thông tin / Hướng dẫn): Nâng cấp thanh tìm kiếm hỗ trợ hiển thị các năm có tháng nhuần (2 tháng Âm lịch gồm tháng thường và tháng nhuần) kèm tháng Dương lịch tương ứng, kể cả tháng vắt qua năm Dương lịch kế tiếp (vd: năm 2033).',
        'Lọc & điều hướng tra cứu Âm lịch: Thêm cụm nút tra nhanh (Năm có tháng nhuần, Nhuần 2000–2050, Năm nay), nhận diện từ khóa tự nhiên (vd: “năm nhuần”, “2 tháng âm lịch”, “tháng 6 nhuần”, “nhuần 2000-2050”), bộ lọc Chỉ năm nhuần / Tất cả năm, lọc theo từng tháng nhuần (1–12) và nút chuyển giai đoạn trước/sau.',
        'Banner thông báo lần truy cập đầu ngày & Cài đặt âm thanh: Hiển thị banner trượt ngang ở góc phải trên kèm âm thanh “meow” khi xuất hiện và phát “meow” lần 2 khi nhấn mở hướng dẫn nhanh (hỗ trợ đóng bằng Esc, nút ×, chạm ra ngoài hoặc vuốt phải trên cảm ứng). Bổ sung công tắc bật/tắt Âm thanh thông báo trong Cài đặt (mặc định: Bật) kèm nút Nghe thử và Xem lại banner.',
      ],
    },
    {
      version: '1.3.13',
      updatedAt: '2026-12-04',
      changes: [
        'Xuất Niên biểu & Ngày giỗ / Sinh nhật: Thêm menu xuất (In, PNG, PDF, DOC, MD, Excel) đặt trước nút đóng trên đầu hộp thoại Niên biểu dòng truyền thừa và Ngày giỗ / Sinh nhật.',
        'Quản lý cơ sở: Thêm trường Diện tích nằm trước và cùng dòng với Vĩ độ, Kinh độ khi sửa cơ sở Chùa / Tổ đình và Tịnh thất / Niệm Phật Đường; hiển thị và xuất kèm thông tin diện tích.',
        'Nút thêm cơ sở: Cập nhật nhãn các nút thêm thành “+ Chùa”, “+ Thất/ Đường” và “+ Quê”.',
        'Hiển thị băng chuyền cơ sở: Các thẻ Chùa, Tịnh thất / Niệm Phật Đường và Quê quán hiển thị dạng băng chuyền cuộn ngang kèm nút điều hướng và tối ưu kích thước trên từng thiết bị.',
        'Thanh lọc đáy: Tối ưu bố cục lưới đa thiết bị để mục Từ nhánh và các ô chọn luôn hiển thị rõ ràng trên di động; cho phép lọc trực tiếp trên mọi trang (kể cả Không gian 3D, bảng, niên biểu, bản đồ và cơ sở) mà không cần quay lại màn hình chính.',
        'Trang chủ: Đổi nút tạo dòng mới thành “Tạo mới”, bổ sung nút “Upload JSON” có biểu tượng nằm cùng hàng và dòng gợi ý “Tạo dòng truyền thừa mới / tại đây”.',
        'Tìm kiếm & hộp thoại: Căn giữa biểu tượng kính lúp trong nút tròn, chỉ giữ một nút đóng (×) ở cuối thanh tìm kiếm và tối ưu hộp thoại Tra quan hệ giữa hai vị trên mọi kích thước thiết bị.',
        'Hiển thị giới phẩm & học vị: Tách rõ nơi dùng chữ viết tắt và nơi hiển thị đầy đủ (ví dụ Đại đức, Cử nhân), không lặp lại cùng lúc dạng viết tắt và đầy đủ trên cùng một chỗ.',
      ],
    },
    {
      version: '1.3.12',
      updatedAt: '2026-12-03',
      changes: [
        'Sao lưu Google Drive: kết nối một lần, không cần popup.',
      ],
    },
    {
      version: '1.3.11',
      updatedAt: '2026-12-03',
      changes: [
        'Sao lưu Google Drive: Kết nối tài khoản Google cá nhân để tự động hoặc chủ động tải tệp JSON dự phòng vào thư mục riêng trên Google Drive, xem danh sách bản sao lưu và khôi phục an toàn.',
      ],
    },
    {
      version: '1.3.10',
      updatedAt: '2026-12-03',
      changes: [
        'Xuất lịch .ics: Bổ sung nút biểu tượng lịch trong mục Ngày giỗ / Sinh nhật và Nhắc sự kiện (hằng năm & chu kỳ 5 năm) kèm bộ chọn 1 năm / 2 năm / 3 năm để xuất file iCalendar (.ics) chuẩn RFC 5545, tự quy đổi ngày Âm lịch sang Dương lịch.',
      ],
    },
    {
      version: '1.3.9',
      updatedAt: '2026-12-03',
      changes: [
        'Giao diện mint: Bổ sung giao diện mới "mint" với bảng màu thảo mộc thanh dịu, thẻ bo mềm mại và điểm nhấn xanh khuynh diệp hài hòa.',
        'Thẻ hồ sơ cá nhân: Tối ưu bố cục phân cột, thẻ ngang và thanh thao tác trên điện thoại, máy tính bảng và máy tính; hoàn thiện chỉnh sửa trực quan và xuất tệp.',
        'Quan hệ truyền thừa: Chuẩn hóa hiển thị đúng chiều quan hệ trên toàn ứng dụng (ví dụ hồ sơ sư phụ hiện Học trò, hồ sơ đệ tử hiện Giáo thọ sư).',
        'Tối ưu đa thiết bị: Tinh chỉnh vùng an toàn màn hình, thao tác chạm, cuộn độc lập trong hộp thoại và khả năng hiển thị trên mọi kích thước thiết bị.',
        'Nhận diện chia sẻ: Cấu hình biểu tượng ứng dụng và ảnh xem trước khi chia sẻ liên kết.',
      ],
    },
    {
      version: '1.3.8',
      updatedAt: '2026-12-03',
      changes: [
        'Không gian 3D: Thu gọn nút cài đặt 3D sát mép phải chỉ với biểu tượng bánh răng, bỏ nền thừa và tránh chồng lấn nút khác.',
        'Sơ đồ cây: Bỏ hiệu ứng chuyển động trên đường nét đứt (các mối quan hệ khác), đặt mặc định bảng màu các đời gợi ý và kích thước thẻ Chi tiết.',
        'Sắp xếp menu: Sắp xếp lại thứ tự các mục trong menu Sơ đồ cây kèm các đường phân cách nét đứt.',
        'Chỉnh sửa lần trước: Thêm mục tóm tắt thao tác thêm/sửa gần nhất ở cuối thanh bên trái, bấm trực tiếp tên thành viên hoặc địa điểm để truy cập nhanh.',
      ],
    },
    {
      version: '1.3.7',
      updatedAt: '2026-12-03',
      changes: [
        'Điều hướng: Gom các mục quản lý cơ sở thành menu thả xuống và đồng bộ biểu tượng trang chủ quay về sơ đồ cây.',
        'Đồng bộ dữ liệu: Tự động chuẩn hóa tên đơn vị hành chính, dấu câu và chữ hoa theo ngôn ngữ từng quốc gia.',
        'Tối ưu hiển thị: Tinh chỉnh hộp thoại Nhắc, bảng 3 cột, vị trí nút Xuất trong thẻ chùa và nền thanh bộ lọc đáy.',
        'Sắp xếp menu: Nhóm lại menu Tra cứu với vạch phân cách nét đứt và đổi nhãn nút "Ẩn/hiện nguồn".',
      ],
    },
    {
      version: '1.3.6',
      updatedAt: '2026-12-03',
      changes: [
        'Tối ưu hiển thị: Tự động đóng bảng hồ sơ thành viên trên di động khi chuyển sang xem chùa hoặc trang khác.',
      ],
    },
    {
      version: '1.3.5',
      updatedAt: '2026-12-03',
      changes: [
        'Giao diện: Nhấn nền và viền phân biệt rõ ràng cho các menu con khi mở trong thanh công cụ bên trái.',
      ],
    },
    {
      version: '1.3.4',
      updatedAt: '2026-12-03',
      changes: [
        'Sắp xếp menu: Chuyển mục "Tô màu theo" và "Kích thước thẻ" từ Trực quan hóa sang Sơ đồ cây.',
      ],
    },
    {
      version: '1.3.3',
      updatedAt: '2026-12-03',
      changes: [
        'Bố cục tiêu đề: Gom cụm nút menu, quay lại, tên dòng, tìm kiếm, tạo nhanh và xuất cây trên cùng một hàng.',
        'Tìm kiếm di động: Mở rộng ô nhập tìm kiếm xuống hàng thứ hai khi nhấn biểu tượng kính lúp.',
      ],
    },
    {
      version: '1.3.2',
      updatedAt: '2026-12-03',
      changes: [
        'Thanh công cụ: Mở rộng ô tìm kiếm mượt mà có nút đóng, bổ sung nút Xuất cây và thu gọn nút quay lại.',
        'Tối ưu hiển thị: Ẩn nhãn phiên bản dưới tiêu đề danh sách dòng ở màn hình chính.',
      ],
    },
    {
      version: '1.3.1',
      updatedAt: '2026-12-03',
      changes: [
        'Tìm kiếm: Thu gọn thanh tìm kiếm thành nút kính lúp nhưng giữ nguyên toàn bộ chức năng lọc.',
      ],
    },
    {
      version: '1.3.0',
      updatedAt: '2026-12-03',
      changes: [
        'Thao tác nhanh: Thay nút thêm bằng nút tròn (+) mở 3 tác vụ: Thêm thành viên, Thông tin và Ghi chú.',
      ],
    },
    {
      version: '1.2.1',
      updatedAt: '2026-12-03',
      changes: [
        'Sửa lỗi: Khởi tạo biến bộ lọc đời/nhánh trước khi đồng bộ thanh công cụ đáy màn hình.',
      ],
    },
    {
      version: '1.2.0',
      updatedAt: '2026-12-03',
      changes: [
        'Bộ lọc đáy: Thêm nút thu/mở thanh lọc đời, nhánh và thống kê với hiệu ứng trượt mượt mà.',
        'Tối ưu hiển thị: Mặc định thu gọn thanh bộ lọc sát mép dưới để mở rộng không gian xem sơ đồ.',
      ],
    },
    {
      version: '1.1.3',
      updatedAt: '2026-12-03',
      changes: [
        'Tối ưu hiển thị: Mặc định ẩn Chú giải và Mini map, thu gọn thành tab nhỏ sát hai mép màn hình.',
      ],
    },
    {
      version: '1.1.2',
      updatedAt: '2026-12-03',
      changes: [
        'Quản lý phiên bản: Chuẩn hóa dữ liệu phiên bản tập trung và cập nhật tự động lên giao diện.',
      ],
    },
    {
      version: '1.1.1',
      updatedAt: '2026-12-03',
      changes: [
        'Màn hình chính: Hỗ trợ cuộn ngang danh sách dòng truyền thừa và hiện thời gian tạo trên từng thẻ.',
        'Chân trang: Bổ sung liên kết góp ý và nút mở Lịch sử thay đổi trên cùng một hàng.',
      ],
    },
    {
      version: '1.1.0',
      updatedAt: '2026-12-02',
      changes: [
        'Bố cục mới: Tách gọn giao diện thành màn hình danh sách dòng và không gian sơ đồ cây.',
        'Tổ chức công cụ: Đưa công cụ vào thanh bên trái thu gọn và tách riêng Danh mục với Dạng cây.',
      ],
    },
    {
      version: '1.0.0',
      updatedAt: '2026-12-01',
      changes: [
        'Ra mắt: Công cụ biên tập, quản lý, tra cứu, trình chiếu và xuất bản cây truyền thừa tông môn.',
      ],
    },
  ],
};
