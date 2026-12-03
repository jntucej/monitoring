import AlyzeAnalyticsDashboard from '@/components/analytics/AlyzeAnalyticsDashboard';

export default async function PrincipalGovernanceAnalyticsPage() {
  return <AlyzeAnalyticsDashboard mode="principal" canDrillDown={false} />;
}
