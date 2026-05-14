/**
 * Estrategia 1: pollDefenderAlerts (Timer Trigger)
 *
 * Flujo: Timer dispara → fetchFilteredAlerts (Graph API) → normalizeGraphAlert → sendEventToPagerDuty
 */

// Mocks deben declararse antes de cualquier require (Jest los eleva automáticamente)
jest.mock("../../src/shared/graphClient");
jest.mock("../../src/shared/pagerduty");
jest.mock("../../src/shared/config");

// Captura los handlers registrados por index.js cuando carga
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

// Cargar index.js dispara el registro de las funciones
require("../../src/functions/index");

const { fetchFilteredAlerts } = require("../../src/shared/graphClient");
const { sendEventToPagerDuty } = require("../../src/shared/pagerduty");
const { getConfig } = require("../../src/shared/config");

// ─────────────────────────────────────────────

describe("Estrategia 1 – pollDefenderAlerts (Timer Trigger)", () => {
  const mockConfig = {
    pagerDutyRoutingKey: "test-routing-key",
    graphLookbackMinutes: 10,
    logGraphAlerts: false,
  };

  const mockAlerts = [
    {
      id: "a1",
      title: "Malware detected",
      severity: "high",
      createdDateTime: "2026-05-14T10:00:00Z",
      serviceSource: "microsoftDefenderForEndpoint",
      classification: "truePositive",
    },
    {
      id: "a2",
      title: "Suspicious login",
      severity: "high",
      createdDateTime: "2026-05-14T10:01:00Z",
      serviceSource: "microsoftDefenderForEndpoint",
      classification: "truePositive",
    },
  ];

  const mockContext = { log: jest.fn(), error: jest.fn() };

  beforeEach(() => {
    getConfig.mockReturnValue(mockConfig);
  });

  test("el handler pollDefenderAlerts queda registrado al cargar index.js", () => {
    expect(capturedHandlers.pollDefenderAlerts).toBeDefined();
    expect(typeof capturedHandlers.pollDefenderAlerts).toBe("function");
  });

  test("envía todas las alertas filtradas a PagerDuty", async () => {
    fetchFilteredAlerts.mockResolvedValue(mockAlerts);
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    await capturedHandlers.pollDefenderAlerts({}, mockContext);

    expect(fetchFilteredAlerts).toHaveBeenCalledWith(mockConfig, 10);
    expect(sendEventToPagerDuty).toHaveBeenCalledTimes(2);
  });

  test("llama a PagerDuty con el evento normalizado correctamente (alerta 1)", async () => {
    fetchFilteredAlerts.mockResolvedValue([mockAlerts[0]]);
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    await capturedHandlers.pollDefenderAlerts({}, mockContext);

    expect(sendEventToPagerDuty).toHaveBeenCalledWith(
      "test-routing-key",
      expect.objectContaining({
        dedupKey: "defender-a1",
        summary: "Defender Alert: Malware detected",
        severity: "high",
        source: "microsoftDefenderForEndpoint",
      })
    );
  });

  test("no llama a PagerDuty cuando Graph no devuelve alertas", async () => {
    fetchFilteredAlerts.mockResolvedValue([]);

    await capturedHandlers.pollDefenderAlerts({}, mockContext);

    expect(sendEventToPagerDuty).not.toHaveBeenCalled();
    expect(mockContext.log).toHaveBeenCalledWith(
      expect.stringContaining("No hay alertas")
    );
  });

  test("loguea las alertas en contexto cuando logGraphAlerts=true", async () => {
    getConfig.mockReturnValue({ ...mockConfig, logGraphAlerts: true });
    fetchFilteredAlerts.mockResolvedValue([mockAlerts[0]]);
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    await capturedHandlers.pollDefenderAlerts({}, mockContext);

    expect(mockContext.log).toHaveBeenCalledWith(
      "Graph alert (raw):",
      expect.any(String)
    );
  });

  test("lanza el error y lo loguea si Graph API falla", async () => {
    fetchFilteredAlerts.mockRejectedValue(new Error("Graph API error"));

    await expect(capturedHandlers.pollDefenderAlerts({}, mockContext)).rejects.toThrow(
      "Graph API error"
    );
    expect(mockContext.error).toHaveBeenCalledWith(
      expect.stringContaining("Error en pollDefenderAlerts"),
      "Graph API error"
    );
  });

  test("lanza el error si PagerDuty falla al enviar una alerta", async () => {
    fetchFilteredAlerts.mockResolvedValue([mockAlerts[0]]);
    sendEventToPagerDuty.mockRejectedValue(new Error("PD unavailable"));

    await expect(capturedHandlers.pollDefenderAlerts({}, mockContext)).rejects.toThrow(
      "PD unavailable"
    );
    expect(mockContext.error).toHaveBeenCalled();
  });

  test("loguea el total de alertas enviadas cuando todo va bien", async () => {
    fetchFilteredAlerts.mockResolvedValue(mockAlerts);
    sendEventToPagerDuty.mockResolvedValue({ status: "success" });

    await capturedHandlers.pollDefenderAlerts({}, mockContext);

    expect(mockContext.log).toHaveBeenCalledWith(
      expect.stringContaining("2")
    );
  });
});
