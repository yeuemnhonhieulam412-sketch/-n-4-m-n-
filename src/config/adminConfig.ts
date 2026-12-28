/**
 * Cấu hình Admin cho APPON – Study Hub.
 *
 * QUAN TRỌNG:
 * - Giữ placeholder bên dưới cho đến khi chủ sở hữu xác nhận Gmail admin thật.
 * - Quyền ghi thực tế trên Firestore được bảo vệ bằng Firestore Security Rules
 *   kiểm tra collection `admins/{uid}` + `request.auth.token.email_verified == true`.
 * - Không bao giờ cấp quyền admin chỉ dựa vào state ở trình duyệt.
 */
export const ADMIN_EMAIL = 'THAY_BANG_DIA_CHI_GMAIL_CUA_TOI';

export const APP_PROJECT_ID = 'appon-ccacf';

export function isConfiguredAdminPlaceholder(email: string): boolean {
  return email === 'THAY_BANG_DIA_CHI_GMAIL_CUA_TOI' || !email.includes('@');
}

export function isEmailMatchingAdmin(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  if (isConfiguredAdminPlaceholder(ADMIN_EMAIL)) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL.trim().toLowerCase();
}
