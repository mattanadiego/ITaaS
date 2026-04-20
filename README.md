# Implementacion Azure Functions - Defender/Sentinel a PagerDuty

Este proyecto implementa lo pedido en ambos documentos:

- **Opcion 1 (Defender directo):** `pollDefenderAlerts` consulta Microsoft Graph `security/alerts_v2`, filtra alertas criticas/true positive y las envia a PagerDuty.
- **Opcion 2 (Sentinel):** `ingestSentinelIncident` recibe un incidente (por HTTP desde Playbook/Automation Rule) y lo reenvia a PagerDuty.

## Requisitos

- Node.js 18+
- Azure Functions Core Tools v4 (viene con el proyecto: `npm install` deja `func` en `node_modules/.bin`; `npm start` lo usa solo)
- Opcional, para tener `func` en cualquier terminal: [instalar Core Tools globalmente](https://learn.microsoft.com/azure/azure-functions/functions-run-local) (por ejemplo `winget install Microsoft.Azure.FunctionsCoreTools`)
- App Registration con permisos de Graph:
  - `SecurityEvents.Read.All` (Application)
- Integration Key (Routing Key) de PagerDuty (Events API v2)

## Configuracion local

1. Copiar `local.settings.json.example` a `local.settings.json`.
2. Completar variables:
   - `PAGERDUTY_ROUTING_KEY`
   - `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`
   - opcionales de filtro (`ALERT_FILTER_*`)
3. Ejecutar:

```bash
npm install
npm start
```

Para probar **solo** la HTTP (sin timer ni Azurite/emulador de colas), deja una terminal abierta con:

```bash
npm run start:http
```

### Si Chrome dice "rechazó la conexión" (ERR_CONNECTION_REFUSED)

Eso significa que **no hay ningún host escuchando** en ese puerto. Tenés que:

1. Ejecutar `npm start` o `npm run start:http` en una terminal **y dejarla abierta** mientras probás.
2. Si ves `Port 7071 is unavailable`, cerrá el otro proceso que usa ese puerto o arrancá con otro puerto: `func start --port 7075` (o `npx func start --port 7075`).

### Probar en el navegador

- Abrí **`http://localhost:7071/api/health`** (GET, sin clave): debe responder JSON con `ok: true`.
- **`/api/ingestSentinelIncident` no se prueba con la barra de direcciones**: es **POST** y en local suele requerir **`?code=<function-key>`** (la clave la muestra la consola al publicar o desde el portal; en local a veces está en la salida de `func start --verbose` o en la carpeta de secretos del host).

Ejemplo con `curl` (reemplazá `CODE` y el body):

```bash
curl -s -X POST "http://localhost:7071/api/ingestSentinelIncident?code=CODE" ^
  -H "Content-Type: application/json" ^
  -d "{\"properties\":{\"title\":\"Prueba\",\"severity\":\"High\"}}"
```

## Funciones incluidas

- `health` (HTTP GET, sin autenticación)
  - Comprueba que el runtime local está arriba.
- `pollDefenderAlerts` (Timer Trigger)
  - Cron configurable con `TIMER_SCHEDULE` (default cada 5 min).
  - Consulta ultimos 10 minutos para evitar duplicar historicos.
  - Requiere **Azure Storage** válido para el timer (local: [Azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite) o cadena de conexión real en `AzureWebJobsStorage`).
- `ingestSentinelIncident` (HTTP Trigger)
  - `POST` con body tipo incidente de Sentinel.
  - Puede ser llamado desde Logic App/Playbook.

## Despliegue en Azure

1. Crear Function App (Node 20 o 18).
2. Configurar Application Settings con las variables del `local.settings`.
3. Publicar:

```bash
func azure functionapp publish <NOMBRE_FUNCTION_APP>
```

## Integracion recomendada segun tus documentos

- Si quieres simplicidad y control total de filtros de Defender, usa el Timer (`pollDefenderAlerts`).
- Si ya tienes Microsoft Sentinel como orquestador, usa Playbook + HTTP (`ingestSentinelIncident`).

