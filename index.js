const { getConfig } = require("./src/shared/config");
const { fetchFilteredAlerts } = require("./src/shared/graphClient");
const { normalizeGraphAlert } = require("./src/shared/normalizers");
const { sendEventToPagerDuty } = require("./src/shared/pagerduty");

async function main() {
  const config = getConfig();
  const alerts = await fetchFilteredAlerts(config, 10);

  if (!alerts.length) {
    console.log("No hay alertas para enviar.");
    return;
  }

  for (const alert of alerts) {
    const event = normalizeGraphAlert(alert);
    await sendEventToPagerDuty(config.pagerDutyRoutingKey, event);
    console.log(`Enviada: ${alert.title}`);
  }

  console.log(`Total enviadas: ${alerts.length}`);
}

main().catch((error) => {
  console.error("Error en ejecución manual:", error.message);
  process.exit(1);
});