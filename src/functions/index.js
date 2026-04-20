const { app } = require("@azure/functions");
const { getConfig } = require("../shared/config");
const { fetchFilteredAlerts } = require("../shared/graphClient");
const { sendEventToPagerDuty } = require("../shared/pagerduty");
const { normalizeGraphAlert, normalizeSentinelIncident } = require("../shared/normalizers");

app.http("health", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async () => ({
    status: 200,
    jsonBody: {
      ok: true,
      hint: "El host local está en marcha. ingestSentinelIncident solo acepta POST (y en Azure requiere ?code=...). Prueba: curl o Postman."
    }
  })
});

app.timer("pollDefenderAlerts", {
  schedule: process.env.TIMER_SCHEDULE || "0 */5 * * * *",
  handler: async (myTimer, context) => {
    try {
      const config = getConfig();
      const alerts = await fetchFilteredAlerts(config, config.graphLookbackMinutes);

      if (!alerts.length) {
        context.log("No hay alertas que cumplan filtros.");
        return;
      }

      for (const alert of alerts) {
        if (config.logGraphAlerts) {
          context.log("Graph alert (raw):", JSON.stringify(alert));
        }
        const event = normalizeGraphAlert(alert);
        await sendEventToPagerDuty(config.pagerDutyRoutingKey, event);
      }

      context.log(`Alertas enviadas a PagerDuty: ${alerts.length}`);
    } catch (error) {
      context.error("Error en pollDefenderAlerts:", error.message);
      throw error;
    }
  }
});

app.http("ingestSentinelIncident", {
  methods: ["POST"],
  authLevel: "function",
  handler: async (request, context) => {
    try {
      const config = getConfig();
      const body = await request.json();
      const incident = body?.incident || body;
      const event = normalizeSentinelIncident(incident);
      const result = await sendEventToPagerDuty(config.pagerDutyRoutingKey, event);

      return {
        status: 202,
        jsonBody: {
          ok: true,
          dedupKey: event.dedupKey,
          pagerDutyStatus: result?.status || "accepted"
        }
      };
    } catch (error) {
      context.error("Error en ingestSentinelIncident:", error.message);
      return {
        status: 500,
        jsonBody: { ok: false, error: error.message }
      };
    }
  }
});
