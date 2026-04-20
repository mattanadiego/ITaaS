function normalizeGraphAlert(alert) {
  return {
    summary: `Defender Alert: ${alert.title || "Sin título"}`,
    source: alert.serviceSource || "Microsoft Defender",
    severity: alert.severity || "low",
    timestamp: alert.createdDateTime || new Date().toISOString(),
    dedupKey: `defender-${alert.id || cryptoRandomFallback()}`,
    customDetails: {
      alertId: alert.id,
      title: alert.title,
      description: alert.description,
      category: alert.category,
      classification: alert.classification,
      determination: alert.determination,
      product: alert.serviceSource,
      status: alert.status,
      alertWebUrl: alert.alertWebUrl
    }
  };
}

function normalizeSentinelIncident(incident) {
  const incidentId = incident?.properties?.incidentNumber || incident?.name || "unknown";
  const severity = incident?.properties?.severity || "medium";
  const title = incident?.properties?.title || "Incidente Sentinel";

  return {
    summary: `Sentinel Incident: ${title}`,
    source: "Microsoft Sentinel",
    severity,
    timestamp: incident?.properties?.createdTimeUtc || new Date().toISOString(),
    dedupKey: `sentinel-${incidentId}`,
    customDetails: {
      incidentId,
      title,
      description: incident?.properties?.description,
      status: incident?.properties?.status,
      owner: incident?.properties?.owner?.assignedTo,
      classification: incident?.properties?.classification,
      providerName: incident?.properties?.providerName,
      labels: incident?.properties?.labels,
      alertIds: incident?.properties?.relatedAnalyticRuleIds
    }
  };
}

function cryptoRandomFallback() {
  return `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

module.exports = { normalizeGraphAlert, normalizeSentinelIncident };
