# Grand Billiards Studio

Bản Android 1.1.0 (2) · `com.ducquanghuy51.grandbilliardsstudio`. React 19, Vite, Three.js WebGL2 và Capacitor 8. Dùng chung cảnh 3D, camera, luật và bộ mô phỏng với bản web.

## Chạy trên web

Cài Node.js 24 và npm. Tại thư mục dự án chạy các lệnh sau.

```sh
npm ci
npm run dev
```

Mở http://localhost:3000. Thêm `?autostart=1&mode=pool_9ball` để vào bàn ngay. Các chế độ gồm Pool 8/9/10 bi, Carom 3 băng, Libre, Snooker 6/15 đỏ và Shot Lab. Có đấu máy và hai người cùng máy. Nhấn P để tạm dừng, C đổi camera, M bật/tắt âm thanh.

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:gpu
```

Bài kiểm tra trình duyệt dùng Chromium SwiftShader để thử bố cục, WebGL2 và mất/khôi phục context. Xem ảnh trong `screens/`. SwiftShader của bản web dùng nhánh phần mềm gốc. Kết quả này không đo FPS trên Android.

## Tải APK từ cloud

1. Trong GitHub mở **Actions → Android 3D**. Chọn lần chạy xanh của nhánh `feat/android-app` và kiểm tra commit.
2. Đăng nhập GitHub, tải **grand-billiards** ở Artifacts. Giải nén và tìm `app-debug.apk`. Tệp AAB dành cho phân phối sau khi ký.
3. Trên Galaxy Tab S10 FE, mở APK bằng My Files. Nếu được hỏi, cho phép ứng dụng quản lý tệp cài từ nguồn này, cài xong hãy thu hồi quyền. Hoặc dùng máy đã ghép đôi qua Wi-Fi và chạy `adb devices`, sau đó `adb install -r app-debug.apk` từ thư mục có APK.
4. Bản debug trên các máy chạy khác nhau có thể khác chữ ký. Để cập nhật giữ dữ liệu hãy dùng cùng khóa ký. Gỡ ứng dụng xóa dữ liệu cục bộ.

## Dựng Android

Cài JDK 21, Android Studio, Android SDK Platform 36, Build Tools 36 và Platform Tools. Đặt JAVA_HOME và ANDROID_HOME đúng thư mục. Chạy `npm ci` rồi `npm run android:sync`. Lệnh này build web, tạo dự án Gradle bằng Capacitor lần đầu, áp dụng cấu hình trong `scripts/android.mjs` và sao chép dist vào app. Thay đổi mã native do script quản lý ở tệp này để lần đồng bộ tiếp theo giữ được thay đổi.

- Android Studio: chạy `npm run android:open`, chờ Gradle sync, chọn Build APK hoặc Generate Signed Bundle / APK và chọn Android App Bundle cho bản phát hành.
- Dòng lệnh trên Linux/macOS: `cd android`, `chmod +x gradlew`, `./gradlew assembleDebug bundleRelease`. Trên Windows dùng `.\gradlew.bat assembleDebug bundleRelease`.
- APK nằm ở `android/app/build/outputs/apk/debug/app-debug.apk`, AAB chưa ký ở `android/app/build/outputs/bundle/release/app-release.aab`. Chạy lại android:sync sau mỗi lần sửa giao diện.

## Chơi và kiểm tra trên thiết bị thật

- Dùng ngang. Vuốt ngắm hoặc giữ hai ngón rồi kéo ngón đầu để xoay. Dùng thanh vi chỉnh cạnh thanh lực, kéo lực xuống và thả để đánh. Đẩy về 0 để hủy. Có thể chuyển từ đánh trực tiếp sang chỉ kéo thanh lực. Mở bảng ép-phê để chọn điểm chạm và nâng đuôi cơ. Chỉnh độ nhạy trong cấu hình trận.
- Back đóng bảng đang mở, tạm dừng hoặc về trang chủ. Chuyển ứng dụng khi đang kéo và khi bi đang lăn, trở lại và kiểm tra không tự đánh hay nhảy thời gian. Kiểm tra âm thanh, rung, tỷ số gần nhất, thống kê và tối đa 50 kết quả đã lưu. Tạm dừng giữ nguyên cảnh trong bộ nhớ, không có chức năng phục hồi cú đánh đang chạy sau khi hệ điều hành hủy tiến trình.
- Bật chế độ máy bay trước khi mở. Kiểm tra chữ Việt, tiếng cơ, tiếng va bi, cả tám thể thức, chuyển sân và xem lại. Font đóng gói từ Fontsource. Mô hình, bản đồ vật liệu và môi trường PMREM được tạo bằng mã, âm thanh tổng hợp bằng Web Audio. Không cần tải HDR hoặc mô hình bên ngoài.
- Dùng WebView cập nhật, tăng tốc phần cứng và GPU hỗ trợ WebGL2. Kiểm tra phản xạ đèn trên bi, vân gỗ, nỉ và dấu lơ, bóng tiếp xúc và bóng đổ, đường ngắm, số bi, camera và spin. Giữ DPR gốc tối đa 2, ACES 1.16, sRGB, bóng PCFSoft 1024², khử răng cưa và mức lọc gốc. Nếu nhận diện phần mềm trên Android, ứng dụng báo lỗi để tránh tự giảm chất lượng. Khi mất context, đợi WebGL phục hồi rồi bấm tiếp tục.
- Đo khung hình bằng Performance trong Chrome DevTools trên bản debug khi phá bi, đổi camera và xem lại. Theo dõi bộ nhớ sau nhiều lần đổi bàn. Nếu gặp màn hình đen, ghi lại mẫu máy, phiên bản WebView, console và logcat trước khi thay đổi cấu hình đồ họa.

### Kiểm tra bản 1.1.0

Khi hệ thống cấp cửa sổ dọc, LandscapeHost xoay WebView 90° và hoán đổi kích thước đo. Android tự chuyển tọa độ chạm. Không cần thay đổi khóa xoay của hệ thống. Tệp tablet-check dùng mã gói riêng để đo trên thiết bị mà không thay thế bản chính.

Các chi tiết bàn cố định cùng vật liệu được gộp khi tạo bàn. Kiểm tra bóng của cơ lúc kéo lực, bi khi lăn, khi đổi bàn và sau khôi phục WebGL. Bản đồ độ sâu được dùng lại chỉ khi các vật thể đổ bóng và ánh sáng giữ nguyên. Đo FPS bằng requestAnimationFrame riêng cho từng tình huống, cùng hướng màn hình, DPR, kích thước canvas và trạng thái máy.
