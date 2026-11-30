import type { Metadata } from "next";
import { AuthGuard } from "@/components/shared/AuthGuard";

export const metadata: Metadata = {
  title: "Faculty | Gate Monitor",
};

export default function FacultyLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={["faculty", "admin", "sysadmin"]}>
      {children}
    </AuthGuard>
  );
}
