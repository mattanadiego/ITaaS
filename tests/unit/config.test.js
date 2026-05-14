describe("getConfig", () => {
  const REQUIRED_VAR = "PAGERDUTY_ROUTING_KEY";

  let originalEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    jest.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function loadConfig() {
    return require("../../src/shared/config").getConfig;
  }

  test("lanza error si falta PAGERDUTY_ROUTING_KEY", () => {
    delete process.env[REQUIRED_VAR];
    const getConfig = loadConfig();
    expect(() => getConfig()).toThrow("PAGERDUTY_ROUTING_KEY");
  });

  test("retorna config válida con todas las variables requeridas", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "test-routing-key";
    process.env.GRAPH_TENANT_ID = "tenant-123";
    process.env.GRAPH_CLIENT_ID = "client-123";
    process.env.GRAPH_CLIENT_SECRET = "secret-123";
    delete process.env.ALERT_FILTER_SEVERITIES;
    delete process.env.ALERT_FILTER_CLASSIFICATIONS;
    delete process.env.ALERT_FILTER_STATUS_EXCLUDE;
    delete process.env.ALERT_GRAPH_LOOKBACK_MINUTES;
    delete process.env.TIMER_SCHEDULE;

    const config = loadConfig()();

    expect(config.pagerDutyRoutingKey).toBe("test-routing-key");
    expect(config.graphTenantId).toBe("tenant-123");
    expect(config.graphClientId).toBe("client-123");
    expect(config.graphClientSecret).toBe("secret-123");
    // defaults
    expect(config.filterSeverities).toEqual(new Set(["high"]));
    expect(config.filterClassifications).toEqual(new Set(["truepositive"]));
    expect(config.filterStatusExclude).toEqual(new Set(["resolved"]));
    expect(config.graphLookbackMinutes).toBe(10);
    expect(config.timerSchedule).toBe("0 */5 * * * *");
    expect(config.logGraphAlerts).toBe(false);
  });

  test('ALERT_FILTER_SEVERITIES="*" devuelve Set vacío (wildcard = sin filtro)', () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.ALERT_FILTER_SEVERITIES = "*";
    const config = loadConfig()();
    expect(config.filterSeverities.size).toBe(0);
  });

  test('ALERT_FILTER_SEVERITIES="all" devuelve Set vacío', () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.ALERT_FILTER_SEVERITIES = "all";
    const config = loadConfig()();
    expect(config.filterSeverities.size).toBe(0);
  });

  test("ALERT_FILTER_SEVERITIES acepta lista CSV", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.ALERT_FILTER_SEVERITIES = "high, medium";
    const config = loadConfig()();
    expect(config.filterSeverities).toEqual(new Set(["high", "medium"]));
  });

  test("graphLookbackMinutes se limita a un máximo de 10080", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.ALERT_GRAPH_LOOKBACK_MINUTES = "99999";
    const config = loadConfig()();
    expect(config.graphLookbackMinutes).toBe(10080);
  });

  test("graphLookbackMinutes se limita a un mínimo de 1 (valor negativo)", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.ALERT_GRAPH_LOOKBACK_MINUTES = "-99";
    const config = loadConfig()();
    expect(config.graphLookbackMinutes).toBe(1);
  });

  test("logGraphAlerts es true con valor '1'", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.LOG_GRAPH_ALERTS = "1";
    const config = loadConfig()();
    expect(config.logGraphAlerts).toBe(true);
  });

  test("logGraphAlerts es true con valor 'true'", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.LOG_GRAPH_ALERTS = "true";
    const config = loadConfig()();
    expect(config.logGraphAlerts).toBe(true);
  });

  test("TIMER_SCHEDULE personalizable", () => {
    process.env.PAGERDUTY_ROUTING_KEY = "key";
    process.env.TIMER_SCHEDULE = "0 0 * * * *";
    const config = loadConfig()();
    expect(config.timerSchedule).toBe("0 0 * * * *");
  });
});
