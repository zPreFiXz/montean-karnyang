import { useEffect } from "react";
import { Navigate } from "react-router";
import { currentUser } from "@/api/auth";
import useAuthStore from "@/stores/useAuthStore";

// ตรวจกับเซิร์ฟเวอร์เบื้องหลัง ไม่ได้ลดความปลอดภัย เพราะทุก API ผ่าน authCheck อยู่แล้ว
// 401 ให้ apiClient ล้างการเข้าสู่ระบบเอง เน็ตหลุดหรือเซิร์ฟเวอร์ปิดไม่นับว่าหมดสิทธิ์
// ห้ามพาไปหน้าเข้าสู่ระบบโดยไม่ล้าง user ไม่งั้น GuestRoute เด้งกลับมาวนไม่หยุด (จอขาว)
const ProtectedRoute = ({ element }) => {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const isSignedIn = !!user && !!token;

  useEffect(() => {
    if (!isSignedIn) {
      if (user || token) clearAuth();
      return;
    }
    currentUser().catch(() => {});
  }, [isSignedIn, user, token, clearAuth]);

  if (!isSignedIn) return <Navigate to="/login" replace />;
  return element;
};

export default ProtectedRoute;
