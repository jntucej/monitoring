import { SysAdminRolesHierarchyMap } from "@/components/sysadmin/SysAdminRolesHierarchyMap";

export default function RolesHierarchyStandalonePage() {
  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
      <div className="mx-auto max-w-[1440px]">
        <SysAdminRolesHierarchyMap />
      </div>
    </div>
  );
}