import { withAuthorization } from "@/middleware/authorization";
import { getPredictions, detectAnomalies } from "@/server/services/analytics/predictions";
import { ok } from "@/server/http/response";

export const GET = withAuthorization(async (req) => {
  const type = req.nextUrl.searchParams.get("type") || undefined;
  const [predictions, anomalies] = await Promise.all([
    getPredictions(type),
    detectAnomalies(),
  ]);

  // Honest metrics: derive the model version from the actual prediction rows.
  // MAPE / RMSE are not computed anywhere yet, so report them as unavailable
  // instead of returning invented figures.
  const modelVersions = Array.from(
    new Set(predictions.map((p) => p.model_version).filter(Boolean)),
  );

  return ok({
    predictions,
    anomalies,
    metrics: {
      mape: null,
      rmse: null,
      model_version: modelVersions.length > 0 ? modelVersions.join(", ") : "unavailable",
      samples: predictions.length,
    },
  });
}, { requiredRole: ["admin", "sysadmin"] });
