const axios = require("axios");
const { ClientSecretCredential, ManagedIdentityCredential } = require("@azure/identity");

const GRAPH_SCOPE = "https://graph.microsoft.com/.default";
const GRAPH_URL_BASE = "https://graph.microsoft.com/v1.0/security/alerts_v2";

function buildGraphFilter(config, minutesBack = 10) {
  const filters = [];

  if (config.filterClassifications.size) {
    const byClass = [...config.filterClassifications]
      .map((value) => `classification eq '${value}'`)
      .join(" or ");
    filters.push(`(${byClass})`);
  }

  if (config.filterSeverities.size) {
    const bySeverity = [...config.filterSeverities]
      .map((value) => `severity eq '${value}'`)
      .join(" or ");
    filters.push(`(${bySeverity})`);
  }

  if (config.filterStatusExclude.size) {
    for (const status of config.filterStatusExclude) {
      filters.push(`status ne '${status}'`);
    }
  }

  const since = new Date(Date.now() - minutesBack * 60_000).toISOString();
  filters.push(`createdDateTime ge ${since}`);

  return filters.join(" and ");
}

function createCredential(config) {
  if (config.graphTenantId && config.graphClientId && config.graphClientSecret) {
    return new ClientSecretCredential(config.graphTenantId, config.graphClientId, config.graphClientSecret);
  }

  if (process.env.AZURE_CLIENT_ID || process.env.IDENTITY_ENDPOINT) {
    return new ManagedIdentityCredential(process.env.AZURE_CLIENT_ID);
  }

  throw new Error("No hay credenciales de Graph configuradas (App Registration o Managed Identity).");
}

async function getGraphToken(config) {
  const credential = createCredential(config);
  const token = await credential.getToken(GRAPH_SCOPE);
  return token.token;
}

async function fetchFilteredAlerts(config, minutesBack = 10) {
  const token = await getGraphToken(config);
  const filter = buildGraphFilter(config, minutesBack);
  const params = new URLSearchParams();
  params.set("$filter", filter);
  params.set("$top", "50");
  params.set("$orderby", "createdDateTime desc");

  const response = await axios.get(`${GRAPH_URL_BASE}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  return response.data.value || [];
}

module.exports = { fetchFilteredAlerts };
