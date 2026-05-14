const axios = require("axios");
const { sendEventToPagerDuty, mapSeverity } = require("../../src/shared/pagerduty");

jest.mock("axios");

// ─────────────────────────────────────────────
// mapSeverity
// ─────────────────────────────────────────────
describe("mapSeverity", () => {
  test.each([
    ["high", "critical"],
    ["HIGH", "critical"],
    ["High", "critical"],
    ["medium", "error"],
    ["MEDIUM", "error"],
    ["low", "warning"],
    ["LOW", "warning"],
    ["informational", "info"],
    ["unknown", "info"],
    [undefined, "info"],
    ["", "info"],
  ])('mapea "%s" → "%s"', (input, expected) => {
    expect(mapSeverity(input)).toBe(expected);
  });
});

// ─────────────────────────────────────────────
// sendEventToPagerDuty
// ─────────────────────────────────────────────
describe("sendEventToPagerDuty", () => {
  const event = {
    dedupKey: "test-dedup-key",
    summary: "Test alert",
    source: "Test source",
    severity: "high",
    timestamp: "2026-05-14T10:00:00Z",
    customDetails: { foo: "bar" },
  };

  test("hace POST a la URL correcta con el payload esperado", async () => {
    axios.post.mockResolvedValue({
      data: { status: "success", message: "Event processed", dedup_key: "test-dedup-key" },
    });

    const result = await sendEventToPagerDuty("routing-key-123", event);

    expect(axios.post).toHaveBeenCalledWith(
      "https://events.pagerduty.com/v2/enqueue",
      expect.objectContaining({
        routing_key: "routing-key-123",
        event_action: "trigger",
        dedup_key: "test-dedup-key",
        payload: expect.objectContaining({
          summary: "Test alert",
          source: "Test source",
          severity: "critical", // high → critical
          timestamp: "2026-05-14T10:00:00Z",
          custom_details: { foo: "bar" },
        }),
      })
    );
    expect(result.status).toBe("success");
  });

  test("propaga errores de red", async () => {
    axios.post.mockRejectedValue(new Error("Network error"));

    await expect(sendEventToPagerDuty("key", event)).rejects.toThrow("Network error");
  });

  test("la severity se convierte correctamente en el payload enviado", async () => {
    axios.post.mockResolvedValue({ data: {} });

    await sendEventToPagerDuty("key", { ...event, severity: "medium" });

    const body = axios.post.mock.calls[0][1];
    expect(body.payload.severity).toBe("error");
  });
});
