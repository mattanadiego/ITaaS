function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta variable de entorno requerida: ${name}`);
  }
  return value;
}

function csvToSet(value, fallback) {
  const source = value || fallback;
  return new Set(
    source
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => item.toLowerCase())
  );
}

/** Sin filtro en OData para este eje: `*`, `all` o cadena vacía (solo si la variable está definida). Si la variable no existe, se usa `fallback`. */
function csvToSetOrWildcard(envValue, fallback) {
  if (envValue === undefined) {
    return csvToSet(undefined, fallback);
  }
  const trimmed = String(envValue).trim();
  if (!trimmed || trimmed === "*" || trimmed.toLowerCase() === "all") {
    return new Set();
  }
  return csvToSet(trimmed, fallback);
}

function getConfig() {
  return {
    pagerDutyRoutingKey: required("PAGERDUTY_ROUTING_KEY"),
    graphTenantId: process.env.GRAPH_TENANT_ID,
    graphClientId: process.env.GRAPH_CLIENT_ID,
    graphClientSecret: process.env.GRAPH_CLIENT_SECRET,
    filterSeverities: csvToSetOrWildcard(process.env.ALERT_FILTER_SEVERITIES, "high"),
    filterClassifications: csvToSetOrWildcard(process.env.ALERT_FILTER_CLASSIFICATIONS, "truepositive"),
    filterStatusExclude: csvToSetOrWildcard(process.env.ALERT_FILTER_STATUS_EXCLUDE, "resolved"),
    graphLookbackMinutes: Math.min(
      Math.max(1, Number.parseInt(process.env.ALERT_GRAPH_LOOKBACK_MINUTES || "10", 10) || 10),
      10080
    ),
    logGraphAlerts: /^(1|true|yes)$/i.test(String(process.env.LOG_GRAPH_ALERTS || "").trim()),
    timerSchedule: process.env.TIMER_SCHEDULE || "0 */5 * * * *"
  };
}

module.exports = { getConfig };
