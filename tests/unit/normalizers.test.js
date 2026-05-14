const { normalizeGraphAlert, normalizeSentinelIncident } = require("../../src/shared/normalizers");

// ─────────────────────────────────────────────
// normalizeGraphAlert
// ─────────────────────────────────────────────
describe("normalizeGraphAlert", () => {
  const baseAlert = {
    id: "alert-123",
    title: "Suspicious activity",
    description: "Potential threat detected",
    severity: "high",
    createdDateTime: "2026-05-14T10:00:00Z",
    serviceSource: "microsoftDefenderForEndpoint",
    category: "Malware",
    classification: "truePositive",
    determination: "malware",
    status: "new",
    alertWebUrl: "https://security.microsoft.com/alerts/alert-123",
  };

  test("mapea todos los campos correctamente", () => {
    const result = normalizeGraphAlert(baseAlert);

    expect(result.summary).toBe("Defender Alert: Suspicious activity");
    expect(result.source).toBe("microsoftDefenderForEndpoint");
    expect(result.severity).toBe("high");
    expect(result.timestamp).toBe("2026-05-14T10:00:00Z");
    expect(result.dedupKey).toBe("defender-alert-123");
    expect(result.customDetails).toMatchObject({
      alertId: "alert-123",
      title: "Suspicious activity",
      description: "Potential threat detected",
      category: "Malware",
      classification: "truePositive",
      determination: "malware",
      product: "microsoftDefenderForEndpoint",
      status: "new",
      alertWebUrl: "https://security.microsoft.com/alerts/alert-123",
    });
  });

  test("usa fallbacks cuando faltan campos", () => {
    const result = normalizeGraphAlert({});

    expect(result.summary).toBe("Defender Alert: Sin título");
    expect(result.source).toBe("Microsoft Defender");
    expect(result.severity).toBe("low");
    expect(result.dedupKey).toMatch(/^defender-\d+-\d+$/);
  });

  test("el dedupKey incluye el id cuando está presente", () => {
    const result = normalizeGraphAlert({ id: "xyz-999" });
    expect(result.dedupKey).toBe("defender-xyz-999");
  });
});

// ─────────────────────────────────────────────
// normalizeSentinelIncident
// ─────────────────────────────────────────────
describe("normalizeSentinelIncident", () => {
  const baseIncident = {
    name: "incident-456",
    properties: {
      incidentNumber: 42,
      title: "Brute Force Attack",
      severity: "High",
      createdTimeUtc: "2026-05-14T09:00:00Z",
      description: "Multiple failed login attempts",
      status: "Active",
      owner: { assignedTo: "analyst@company.com" },
      classification: "TruePositive",
      providerName: "Azure Sentinel",
      labels: [],
      relatedAnalyticRuleIds: ["rule-1"],
    },
  };

  test("mapea todos los campos correctamente", () => {
    const result = normalizeSentinelIncident(baseIncident);

    expect(result.summary).toBe("Sentinel Incident: Brute Force Attack");
    expect(result.source).toBe("Microsoft Sentinel");
    expect(result.severity).toBe("High");
    expect(result.timestamp).toBe("2026-05-14T09:00:00Z");
    expect(result.dedupKey).toBe("sentinel-42");
    expect(result.customDetails).toMatchObject({
      incidentId: 42,
      title: "Brute Force Attack",
      description: "Multiple failed login attempts",
      status: "Active",
      owner: "analyst@company.com",
      classification: "TruePositive",
    });
  });

  test("usa fallbacks cuando no hay properties", () => {
    const result = normalizeSentinelIncident({});

    expect(result.summary).toBe("Sentinel Incident: Incidente Sentinel");
    expect(result.severity).toBe("medium");
    expect(result.dedupKey).toBe("sentinel-unknown");
  });

  test("usa null cuando no hay owner", () => {
    const result = normalizeSentinelIncident({ properties: { incidentNumber: 1, title: "T" } });
    expect(result.customDetails.owner).toBeUndefined();
  });

  test("prefiere incidentNumber sobre name para el dedupKey", () => {
    const result = normalizeSentinelIncident({
      name: "incident-fallback",
      properties: { incidentNumber: 7 },
    });
    expect(result.dedupKey).toBe("sentinel-7");
  });

  test("usa name cuando no hay incidentNumber", () => {
    const result = normalizeSentinelIncident({ name: "my-incident" });
    expect(result.dedupKey).toBe("sentinel-my-incident");
  });
});
