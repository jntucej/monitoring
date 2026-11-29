import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { CampusHub } from "@/components/student/CampusHub";

export default function CampusPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CampusHub />
    </Suspense>
  );
}
