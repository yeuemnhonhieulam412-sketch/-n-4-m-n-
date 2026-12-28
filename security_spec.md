# Bảo mật & Quy tắc truy cập Firestore — APPON Study Hub

## 1. Xác thực & Vai trò
- Xác thực: Google Sign-In (`firebase/auth`, popup). Không dùng email/password hoặc anonymous auth.
- Vai trò:
  - **Học viên (authenticated user)**: đọc nội dung đã xuất bản (`courses`, `lessons`, `questions` có `published == true`), đọc `appSettings/public`, toàn quyền đọc/ghi dữ liệu cá nhân trong `users/{uid}` và subcollections (`progress`, `wrongQuestions`, `examHistory`, `notes`), **không thể tự nâng `role` lên `admin`**.
  - **Quản trị viên (Admin)**: được xác định ở tầng backend thông qua sự tồn tại của document `admins/{request.auth.uid}` VÀ `request.auth.token.email_verified == true`.
  - **Khách chưa đăng nhập**: chỉ có thể đọc nội dung tĩnh đóng gói sẵn trong ứng dụng (local mode) hoặc đọc `courses`/`lessons`/`questions` đã xuất bản (`published == true`) và `appSettings/public`. Mọi thao tác ghi đều yêu cầu đăng nhập.

## 2. Quy tắc bảo vệ theo Collection
| Path | Đọc | Tạo / Sửa | Xóa |
| --- | --- | --- | --- |
| `courses/{courseId}` | `published == true` hoặc Admin | Admin only | Admin only |
| `lessons/{lessonId}` | `published == true` hoặc Admin | Admin only | Admin only |
| `questions/{questionId}` | `published == true` hoặc Admin | Admin only | Admin only |
| `users/{uid}` | Chính chủ (`uid`) hoặc Admin | Chính chủ (không được tự đặt/sửa `role` thành `admin`) | Admin only |
| `users/{uid}/progress/{questionId}` | Chính chủ hoặc Admin | Chính chủ (schema hợp lệ) | Chính chủ hoặc Admin |
| `users/{uid}/wrongQuestions/{questionId}` | Chính chủ hoặc Admin | Chính chủ (schema hợp lệ) | Chính chủ hoặc Admin |
| `users/{uid}/examHistory/{examId}` | Chính chủ hoặc Admin | Chính chủ (tạo mới, bất biến sau khi lưu) | Chính chủ hoặc Admin |
| `users/{uid}/notes/{noteId}` | Chính chủ hoặc Admin | Chính chủ (schema hợp lệ) | Chính chủ hoặc Admin |
| `admins/{uid}` | Chính chủ (đọc doc của mình) hoặc Admin | Admin hiện tại only (không ai tự tạo chính mình) | Admin hiện tại only |
| `adminAuditLogs/{logId}` | Admin only | Admin only (create only, immutable) | **Từ chối (false)** |
| `appSettings/{docId}` | Công khai với `public`; Admin với doc khác | Admin only | Admin only |
| `importDrafts/{draftId}` | Admin only | Admin only | Admin only |

## 3. Kiểm thử logic quyền (Security Matrix)
1. **Học viên cố tự nâng quyền** (`update users/{uid}` với `role: 'admin'`): BỊ TỪ CHỐI vì rule buộc `role == resource.data.role` (hoặc tạo mới chỉ được `role == 'student'`).
2. **Học viên cố tự ghi vào `admins/{uid}`**: BỊ TỪ CHỐI vì chỉ tài khoản đã tồn tại trong `admins/{request.auth.uid}` mới được ghi.
3. **Học viên cố sửa/xóa câu hỏi trong `questions/{id}`**: BỊ TỪ CHỐI vì `isAdmin()` trả về `false`.
4. **Học viên cố đọc dữ liệu `users/{otherUid}/progress/...`**: BỊ TỪ CHỐI vì `request.auth.uid != otherUid`.
5. **Học viên cố sửa/xóa `adminAuditLogs`**: BỊ TỪ CHỐI (`allow update, delete: if false`).
6. **Admin có `email_verified == false`**: BỊ TỪ CHỐI quyền Admin.

## 4. Lưu ý vận hành
Hãy rà soát lại `firestore.rules` và khởi tạo document `admins/{ADMIN_UID}` đầu tiên thủ công trên Firebase Console trước khi chia sẻ công khai.
