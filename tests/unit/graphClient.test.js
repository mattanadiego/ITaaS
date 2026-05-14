const axios = require("axios");

jest.mock("axios");

jest.mock("@azure/identity", () => ({
  ClientSecretCredential: jest.fn().mockImplementation(() => ({
    getToken: jest.fn().mockResolvedValue({ token: "mock-graph-token" }),
  })),
  ManagedIdentityCredential: jest.fn().mockImplementation(() => ({
    getToken: jest.fn().mockResolvedValue({ token: "mock-managed-token" }),
  })),
}));

const { fetchFilteredAlerts } = require("../../src/shared/graphClient");

const baseConfig = {
  graphTenantId: "tenant-123",
  graphClientId: "client-123",
  graphClientSecret: "secret-123",
  filterSeverities: new Set(["high"]),
  filterClassifications: new Set(["truepositive"]),
  filterStatusExclude: new Set(["resolved"]),
};

describe("fetchFilteredAlerts", () => {
  test("devuelve el array de alertas de la respuesta de Graph", async () => {
    const mockAlerts = [
      { id: "a1", title: "Alert 1", severity: "high" },
      { id: "a2", title: "Alert 2", severity: "high" },
    ];
    axios.get.mockResolvedValue({ data: { value: mockAlerts } });

    const result = await fetchFilteredAlerts(baseConfig, 10);

    expect(result).toEqual(mockAlerts);
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining("graph.microsoft.com"),
      expect.objectContaining({
        headers: { Authorization: "Bearer mock-graph-token" },
      })
    );
  });

  test("devuelve array vacío cuando no hay alertas", async () => {
    axios.get.mockResolvedValue({ data: { value: [] } });

    const result = await fetchFilteredAlerts(baseConfig, 10);
    expect(result).toEqual([]);
  });

  test("devuelve array vacío cuando value es undefined", async () => {
    axios.get.mockResolvedValue({ data: {} });

    const result = await fetchFilteredAlerts(baseConfig, 10);
    expect(result).toEqual([]);
  });

  test("incluye filtros de severity, classification y status en la URL", async () => {
    axios.get.mockResolvedValue({ data: { value: [] } });

    await fetchFilteredAlerts(baseConfig, 5);

    const url = decodeURIComponent(axios.get.mock.calls[0][0]).replace(/\+/g, " ");
    expect(url).toContain("severity eq 'high'");
    expect(url).toContain("classification eq 'truepositive'");
    expect(url).toContain("status ne 'resolved'");
  });

  test("incluye ventana de tiempo (createdDateTime ge) en el filtro", async () => {
    axios.get.mockResolvedValue({ data: { value: [] } });

    const before = new Date(Date.now() - 10 * 60_000);
    await fetchFilteredAlerts(baseConfig, 10);

    const url = decodeURIComponent(axios.get.mock.calls[0][0]).replace(/\+/g, " ");
    expect(url).toContain("createdDateTime ge");

    // Verifica que la fecha en el filtro sea aproximadamente correcta (±5 seg)
    const match = url.match(/createdDateTime ge ([\d\-T:.Z]+)/);
    expect(match).not.toBeNull();
    const filterDate = new Date(match[1]);
    expect(Math.abs(filterDate - before)).toBeLessThan(5000);
  });

  test("omite filtro de severity cuando el Set está vacío (wildcard)", async () => {
    axios.get.mockResolvedValue({ data: { value: [] } });

    const configNoSeverity = { ...baseConfig, filterSeverities: new Set() };
    await fetchFilteredAlerts(configNoSeverity, 10);

    const url = decodeURIComponent(axios.get.mock.calls[0][0]);
    expect(url).not.toContain("severity eq");
  });

  test("propaga errores de Graph API", async () => {
    axios.get.mockRejectedValue(new Error("Graph API unavailable"));

    await expect(fetchFilteredAlerts(baseConfig, 10)).rejects.toThrow("Graph API unavailable");
  });
});
