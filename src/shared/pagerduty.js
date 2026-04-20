const axios = require("axios");

const PD_EVENTS_URL = "https://events.pagerduty.com/v2/enqueue";

function mapSeverity(severity) {
  switch ((severity || "").toLowerCase()) {
    case "high":
      return "critical";
    case "medium":
      return "error";
    case "low":
      return "warning";
    default:
      return "info";
  }
}

async function sendEventToPagerDuty(routingKey, event) {
  const response = await axios.post(PD_EVENTS_URL, {
    routing_key: routingKey,
    event_action: "trigger",
    dedup_key: event.dedupKey,
    payload: {
      summary: event.summary,
      source: event.source,
      severity: mapSeverity(event.severity),
      timestamp: event.timestamp,
      custom_details: event.customDetails
    }
  });

  return response.data;
}

module.exports = { sendEventToPagerDuty, mapSeverity };
