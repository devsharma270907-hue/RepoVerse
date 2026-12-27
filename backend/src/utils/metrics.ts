/**
 * Lightweight in-process operational metrics (no source code, no PII, no secrets).
 * Exposed via GET /metrics for health dashboards and uptime monitoring.
 */

const startedAt = Date.now();

const httpRequests = {
  total: 0,
  status2xx: 0,
  status3xx: 0,
  status4xx: 0,
  status5xx: 0,
};

const analyses = {
  queued: 0,
  done: 0,
  failed: 0,
  cancelled: 0,
  retried: 0,
};

export function recordHttpResponse(statusCode: number): void {
  httpRequests.total++;
  if (statusCode >= 500) httpRequests.status5xx++;
  else if (statusCode >= 400) httpRequests.status4xx++;
  else if (statusCode >= 300) httpRequests.status3xx++;
  else if (statusCode >= 200) httpRequests.status2xx++;
}

export function recordAnalysisMetric(
  event: keyof typeof analyses
): void {
  analyses[event]++;
}

export function getMetricsSnapshot() {
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    http: { ...httpRequests },
    analyses: { ...analyses },
    memoryMb: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
    },
  };
}
