/**
 * Estrategia 2: ingestSentinelIncident (HTTP Trigger)
 *
 * Flujo: POST recibido desde Playbook/Logic App → normalizeSentinelIncident → sendEventToPagerDuty
 */

jest.mock("../../src/shared/pagerduty");
jest.mock("../../src/shared/config");

// Captura los handlers registrados por index.js
const capturedHandlers = {};
jest.mock("@azure/functions", () => ({
  app: {
    http: (name, opts) => {
      capturedHandlers[name] = opts.handler;
    },
    timer: (name, opts) => {
      capturedHandlers[name] = opts.handler;
    },
  },
}));

require("../../src/functions/index");

const { sendEventToPagerDuty } = require("../../src/shared/pagerduty");
const { getConfig } = require("../../src/shared/config");

// ─────────────────────────────────────────────

function makeRequest(body) {
  return { json: jest.fn().mockResolvedValue(body) };
}

describe("Estrategia 2 – ingestSentinelIncident (HTTP Trigger)", () => {
  const mockConfig = { pagerDutyRoutingKey: "test-routing-key" };
  const mockContext = { log: jest.fn(), error: jest.fn() };

  const mockIncident = {
    properties: {
      incidentNumber: 99,
      title: "Lateral movement detected",
      severity: "High",
      createdTimeUtc: "2026-05-14T08:00:00Z",
      description: "Anomalous lateral movement across hosts",
      status: "Active",
      owner: { assignedTo: "analyst@company.com" },
      classification: "TruePositive",
    },
  };

  beforeEach(() => {
    getConfig.mockReturnValue(mockConfig);
  });

  test("el handler ingestSentinelIncident queda registrado al cargar index.js", () => {
    expect(capturedHandlers.ingestSentinelIncident).toBeDefined();
    expect(typeof capturedHandlers.ingestSentinelIncident).toBe("function");
  });

  test("procesa un incidente Sentinel y responde 202", async () => {
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    const response = await capturedHandlers.ingestSentinelIncident(
      makeRequest(mockIncident),
      mockContext
    );

    expect(response.status).toBe(202);
    expect(response.jsonBody.ok).toBe(true);
    expect(response.jsonBody.dedupKey).toBe("sentinel-99");
    expect(response.jsonBody.pagerDutyStatus).toBe("success");
  });

  test("llama a PagerDuty con el evento normalizado correctamente", async () => {
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    await capturedHandlers.ingestSentinelIncident(makeRequest(mockIncident), mockContext);

    expect(sendEventToPagerDuty).toHaveBeenCalledWith(
      "test-routing-key",
      expect.objectContaining({
        dedupKey: "sentinel-99",
        summary: "Sentinel Incident: Lateral movement detected",
        source: "Microsoft Sentinel",
        severity: "High",
        timestamp: "2026-05-14T08:00:00Z",
      })
    );
  });

  test("acepta body con wrapper { incident: {...} } (formato Logic App)", async () => {
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    const wrappedBody = { incident: mockIncident };
    const response = await capturedHandlers.ingestSentinelIncident(
      makeRequest(wrappedBody),
      mockContext
    );

    expect(response.status).toBe(202);
    expect(response.jsonBody.dedupKey).toBe("sentinel-99");
  });

  test("responde 500 si PagerDuty no está disponible", async () => {
    sendEventToPagerDuty.mockRejectedValue(new Error("PD unavailable"));

    const response = await capturedHandlers.ingestSentinelIncident(
      makeRequest(mockIncident),
      mockContext
    );

    expect(response.status).toBe(500);
    expect(response.jsonBody.ok).toBe(false);
    expect(response.jsonBody.error).toBe("PD unavailable");
    expect(mockContext.error).toHaveBeenCalled();
  });

  test("maneja body vacío {} sin crashear, responde 202", async () => {
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    const response = await capturedHandlers.ingestSentinelIncident(makeRequest({}), mockContext);

    expect(response.status).toBe(202);
    expect(response.jsonBody.dedupKey).toBe("sentinel-unknown");
  });

  test("el dedupKey en la respuesta coincide con el enviado a PagerDuty", async () => {
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    const response = await capturedHandlers.ingestSentinelIncident(
      makeRequest(mockIncident),
      mockContext
    );

    const pdCall = sendEventToPagerDuty.mock.calls[0][1];
    expect(response.jsonBody.dedupKey).toBe(pdCall.dedupKey);
  });

  test("responde 'accepted' como pagerDutyStatus cuando PagerDuty no devuelve status", async () => {
    sendEventToPagerDuty.mockResolvedValue({});

    const response = await capturedHandlers.ingestSentinelIncident(
      makeRequest(mockIncident),
      mockContext
    );

    expect(response.jsonBody.pagerDutyStatus).toBe("accepted");
  });
});
