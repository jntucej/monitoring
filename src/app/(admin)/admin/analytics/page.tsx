import AlyzeAnalyticsDashboard from '@/components/analytics/AlyzeAnalyticsDashboard';

export default async function AdminAnalyticsPage() {
  const canDrillDown = true;
  return <AlyzeAnalyticsDashboard mode="admin" canDrillDown={canDrillDown} />;
}
