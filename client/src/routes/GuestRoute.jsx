import { Navigate } from "react-router";
import useAuthStore from "@/stores/useAuthStore";

// เงื่อนไขต้องตรงกับ ProtectedRoute ไม่งั้นสองหน้าส่งกันไปมาไม่หยุด
const GuestRoute = ({ element }) => {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);

  if (user && token) {
    return <Navigate to="/dashboard" replace />;
  }

  return element;
};

export default GuestRoute;
