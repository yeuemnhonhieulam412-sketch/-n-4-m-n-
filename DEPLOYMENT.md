# Hướng dẫn triển khai APPON – Study Hub (Firebase)

Dự án Firebase mục tiêu: **`appon-ccacf`**
Database ID (Firestore Enterprise): **`ai-studio-a008e44c-abb8-44ed-bb01-98895b922af9`**

> Lưu ý: Tài liệu này hướng dẫn triển khai lên Firebase Hosting & Firestore. Ứng dụng chưa được tuyên bố online công khai cho tới khi bạn thực thi các bước deploy và nhận URL thật từ Firebase Hosting.

## 1. Cập nhật Gmail Admin trước khi triển khai
1. Mở file `/src/config/adminConfig.ts` và thay placeholder:
   ```ts
   export const ADMIN_EMAIL = 'THAY_BANG_DIA_CHI_GMAIL_CUA_TOI';
   ```
   bằng địa chỉ Gmail admin thật của bạn (đã xác minh).
2. Sau khi đăng nhập lần đầu vào ứng dụng bằng Google, lấy `uid` của tài khoản trong **Firebase Console → Authentication → Users**.
3. Tạo thủ công document đầu tiên trong Firestore (database `ai-studio-a008e44c-abb8-44ed-bb01-98895b922af9`):
   - Collection: `admins`
   - Document ID: `<UID_ADMIN>`
   - Fields:
     - `uid`: `"<UID_ADMIN>"` (string)
     - `email`: `"<GMAIL_ADMIN>"` (string)
     - `role`: `"admin"` (string)
     - `createdAt`: `"2026-12-27T00:00:00.000Z"` (string)
4. Đảm bảo domain triển khai (ví dụ `appon-ccacf.web.app`, `appon-ccacf.firebaseapp.com`, hoặc custom domain) đã nằm trong **Firebase Console → Authentication → Settings → Authorized domains**.

## 2. Kiểm tra & biên dịch ứng dụng cục bộ
```bash
npm install
npx --yes tsx --test src/utils/quizLogic.test.ts
npx eslint firestore.rules
npm run lint
npm run build
```

## 3. Triển khai Firestore Rules & Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
firebase use appon-ccacf
firebase deploy --only firestore:rules
firebase deploy --only hosting
```

## 4. Danh sách file cấu hình chính
- `firebase-applet-config.json`: cấu hình web app Firebase & Firestore Database ID.
- `firebase.json`: cấu hình Hosting (`dist`, SPA rewrites, header no-cache cho `/sw.js`, `manifest+json`).
- `firebase-blueprint.json`: sơ đồ dữ liệu 12 collection của Firestore.
- `firestore.rules` (và bản nháp `DRAFT_firestore.rules`): quy tắc bảo mật phân quyền học viên / admin.
- `eslint.config.js`: cấu hình lint security rules.
- `security_spec.md`: ma trận quyền truy cập & kịch bản kiểm thử bảo mật.
- `src/config/adminConfig.ts`: nơi giữ placeholder `ADMIN_EMAIL`.

## 5. Checklist sau khi deploy
- Mở URL Hosting thật và đăng nhập Google (popup).
- Kiểm tra lưu tiến độ, câu sai, ghi chú và lịch sử thi thử trên Firestore.
- Kiểm tra tải lại trang ở chế độ ngoại tuyến (PWA Service Worker).
- Rà soát lại `firestore.rules` trước khi chia sẻ ứng dụng rộng rãi.
