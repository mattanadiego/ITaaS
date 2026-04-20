# Guía paso a paso: Defender / Sentinel → Azure Functions → PagerDuty

Esta guía detalla qué hacer en cada sitio web y en Azure para implementar lo descrito en los documentos de **Defender + PagerDuty** (vía Microsoft Graph) y **Sentinel + PagerDuty**, usando este repositorio.

**Enlaces oficiales (usar la URL completa en el navegador):**

- PagerDuty: [https://www.pagerduty.com/](https://www.pagerduty.com/)
- Consola PagerDuty: [https://app.pagerduty.com/](https://app.pagerduty.com/)
- Documentación Services e integraciones: [https://support.pagerduty.com/docs/services-and-integrations](https://support.pagerduty.com/docs/services-and-integrations)
- Escalation policies: [https://support.pagerduty.com/docs/escalation-policies](https://support.pagerduty.com/docs/escalation-policies)
- Events API v2 (PagerDuty): [https://developer.pagerduty.com/docs/events-api-v2/overview/](https://developer.pagerduty.com/docs/events-api-v2/overview/)
- Portal Azure: [https://portal.azure.com/](https://portal.azure.com/)
- Visión general Microsoft Graph Security: [https://learn.microsoft.com/graph/api/resources/security-api-overview](https://learn.microsoft.com/graph/api/resources/security-api-overview)
- Azurite (emulador Storage local): [https://learn.microsoft.com/azure/storage/common/storage-use-azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite)
- Crear Function App: [https://learn.microsoft.com/azure/azure-functions/functions-create-function-app-portal](https://learn.microsoft.com/azure/azure-functions/functions-create-function-app-portal)
- Azure CLI: [https://learn.microsoft.com/cli/azure/install-azure-cli](https://learn.microsoft.com/cli/azure/install-azure-cli)
- Ejecutar Functions localmente: [https://learn.microsoft.com/azure/azure-functions/functions-run-local](https://learn.microsoft.com/azure/azure-functions/functions-run-local)
- Microsoft Sentinel (intro): [https://learn.microsoft.com/azure/sentinel/overview](https://learn.microsoft.com/azure/sentinel/overview)

---

## Qué hace este proyecto (resumen)

| Documento de negocio | Función en el código | Idea |
|----------------------|----------------------|------|
| Defender → Graph → PagerDuty | `pollDefenderAlerts` (Timer) | Consulta `security/alerts_v2` en Graph, filtra (p. ej. severidad alta, clasificación true positive) y envía eventos a PagerDuty. |
| Sentinel → PagerDuty | `ingestSentinelIncident` (HTTP POST) | Sentinel (Logic App / Playbook) llama por HTTP a tu función; la función envía a PagerDuty. |
| Comprobar que el host corre | `health` (HTTP GET) | Respuesta simple sin clave; útil en local o en Azure. |

Archivo de configuración local: copiar `local.settings.json.example` a `local.settings.json` y completar valores.

---

## Requisitos en tu PC

1. **Node.js** 18 o 20: [https://nodejs.org/](https://nodejs.org/)
2. En la carpeta del proyecto: `npm install` (incluye Azure Functions Core Tools como dependencia de desarrollo).
3. Cuenta con acceso a **Azure** (suscripción) y, si aplica, **PagerDuty** corporativo.

---

## Parte A — PagerDuty (los dos caminos lo usan)

### A.1. Cuenta y acceso

1. Abrí [https://www.pagerduty.com/](https://www.pagerduty.com/).
2. Si tu empresa **ya tiene** PagerDuty: pedí acceso a un administrador; no necesitás registrarte en un trial personal.
3. Si **no existe** cuenta organizacional: seguí el flujo de registro / prueba que ofrezca el sitio.
4. Iniciá sesión en la consola (típicamente [https://app.pagerduty.com/](https://app.pagerduty.com/) o el subdominio que te asignen).

### A.2. Conceptos que vas a usar

- **User**: tu usuario.
- **Team** (opcional): agrupa personas.
- **Escalation policy**: a quién y en qué orden se notifica ante un incidente.
- **Service**: canal donde entran las alertas de un sistema (Microsoft / tu integración).
- **Integration** dentro del servicio: aquí obtendrás la **Integration Key** para **Events API v2**.

### A.3. Crear o revisar una Escalation Policy

1. En el menú lateral, buscá **People** → **Escalation Policies** (el nombre exacto puede variar ligeramente según la UI).
2. **Create** una nueva o usá una existente del equipo.
3. Definí a quién notificar primero (usuario, schedule, etc.).
4. Guardá y recordá el **nombre** de la policy.

Referencia: [https://support.pagerduty.com/docs/escalation-policies](https://support.pagerduty.com/docs/escalation-policies)

### A.4. Crear el Service

1. Menú **Services** → **Service Directory** (o equivalente).
2. **New Service** / **Create service**.
3. **Name**: por ejemplo `Microsoft Defender`, `Microsoft Sentinel` o `Security - Microsoft`.
4. **Description** (opcional).
5. **Escalation Policy**: elegí la creada en A.3.
6. En el paso de **Integrations**:
   - Añadí una integración **Events API v2** (o plantilla compatible que genere esa integración).
7. Finalizá la creación del servicio.

Referencia: [https://support.pagerduty.com/docs/services-and-integrations](https://support.pagerduty.com/docs/services-and-integrations)

### A.5. Obtener la Integration Key (routing key)

1. Entrá al **Service** recién creado.
2. Pestaña **Integrations**.
3. Abrí la integración **Events API v2**.
4. Copiá la **Integration Key** (a veces llamada **Routing key**).
5. Ese valor es tu **`PAGERDUTY_ROUTING_KEY`** en `local.settings.json` y en **Application settings** de la Function App en Azure.

Referencia técnica del API: [https://developer.pagerduty.com/docs/events-api-v2/overview/](https://developer.pagerduty.com/docs/events-api-v2/overview/)

### A.6. Prueba opcional contra PagerDuty

Podés enviar un evento de prueba con herramientas como `curl` al endpoint **https://events.pagerduty.com/v2/enqueue** usando el JSON que define PagerDuty (PD-CEF). Objetivo: ver un **incidente nuevo** en ese Service. Tu código del repositorio ya publica hacia ese endpoint.

---

## Parte B — Microsoft Azure y Entra ID (app para Graph — camino Defender)

> Necesario para **`pollDefenderAlerts`** (consulta Graph). Si **solo** usás **Sentinel → HTTP → Function**, igual necesitarás **Azure** para hospedar la Function; el **App Registration** de Graph es obligatorio solo para el timer que lee alertas.

### B.1. Entrar al portal de Azure

1. Abrí [https://portal.azure.com/](https://portal.azure.com/).
2. Iniciá sesión con tu cuenta organizacional.
3. Si no tenés suscripción, un administrador de cloud debe asignarte una o crear la facturación que corresponda.

### B.2. Registrar una aplicación en Microsoft Entra ID

1. En el buscador superior del portal escribí **Microsoft Entra ID** y abrilo.
2. **App registrations** → **New registration**.
3. **Name**: por ejemplo `Funciones-SecurityAlerts-Graph`.
4. **Supported account types**: en muchos entornos corporativos, **Accounts in this organizational directory only** (single tenant).
5. **Register**.
6. Anotá:
   - **Application (client) ID** → variable **`GRAPH_CLIENT_ID`**
   - **Directory (tenant) ID** → variable **`GRAPH_TENANT_ID`**

### B.3. Crear un client secret

1. En la app → **Certificates & secrets** → **New client secret**.
2. Descripción y vencimiento → **Add**.
3. Copiá el **Value** del secret inmediatamente (no se vuelve a mostrar) → **`GRAPH_CLIENT_SECRET`**.

### B.4. Permisos de aplicación en Microsoft Graph

1. En la app → **API permissions** → **Add a permission** → **Microsoft Graph** → **Application permissions**.
2. Agregá **`SecurityEvents.Read.All`** (lectura de eventos de seguridad; verificá el nombre exacto en el portal si hubiera variantes).
3. Pulsá **Grant admin consent** para el directorio (requiere rol adecuado o que un admin lo apruebe).

Documentación: [https://learn.microsoft.com/graph/api/resources/security-api-overview](https://learn.microsoft.com/graph/api/resources/security-api-overview)

### B.5. Volcar valores en `local.settings.json`

En la sección `Values` de `local.settings.json` (sin los símbolos `< >`):

- `GRAPH_TENANT_ID`
- `GRAPH_CLIENT_ID`
- `GRAPH_CLIENT_SECRET`
- `PAGERDUTY_ROUTING_KEY` (de la Parte A)

---

## Parte C — Azure Storage (timer y Function App)

El trigger **Timer** (`pollDefenderAlerts`) usa **Azure Storage** internamente (locks). La **Function App** en Azure también requiere **`AzureWebJobsStorage`**.

### C.1. Opción recomendada en Azure (producción)

1. En [https://portal.azure.com/](https://portal.azure.com/) → **Create a resource** → **Storage account**.
2. Creá la cuenta (idealmente misma región que la Function App).
3. **Access keys** → copiá **Connection string** → usala como **`AzureWebJobsStorage`** en la Function App (y en local si probás el timer en serio).

### C.2. Opción local (solo desarrollo)

- Instalá y ejecutá **Azurite**: [https://learn.microsoft.com/azure/storage/common/storage-use-azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite)
- O usá la **connection string** de una cuenta real también en desarrollo.

### C.3. Si querés evitar Storage al principio

Ejecutá solo las funciones HTTP:

```bash
npm run start:http
```

Eso levanta `health` e `ingestSentinelIncident` sin cargar el timer (menos dependencias en tu máquina).

---

## Parte D — Crear la Function App en Azure

1. [https://portal.azure.com/](https://portal.azure.com/) → **Create a resource** → buscá **Function App** → **Create**.
2. **Subscription** y **Resource group**.
3. **Function App name**: nombre único global (ej. `itaas-security-alerts-xx`).
4. **Publish**: **Code**.
5. **Runtime stack**: **Node.js** (18 o 20 según disponibilidad en el portal).
6. **Region**: la que use tu organización.
7. **Operating System**: **Windows** o **Linux**.
8. **Plan**: **Consumption** suele alcanzar para empezar.
9. El asistente suele crear o asociar una **Storage account**; esa conexión alimenta **`AzureWebJobsStorage`**.
10. **Review + create** → **Create**.

Guía: [https://learn.microsoft.com/azure/azure-functions/functions-create-function-app-portal](https://learn.microsoft.com/azure/azure-functions/functions-create-function-app-portal)

---

## Parte E — Variables de entorno en la Function App

1. Abrí el recurso **Function App**.
2. **Settings** → **Environment variables** (en portales recientes) o **Configuration** → **Application settings**.
3. Agregá las mismas claves que en `local.settings.json` → `Values`, por ejemplo:
   - `PAGERDUTY_ROUTING_KEY`
   - `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET` (si usás Graph)
   - `ALERT_FILTER_SEVERITIES`, `ALERT_FILTER_CLASSIFICATIONS`, `ALERT_FILTER_STATUS_EXCLUDE`, `TIMER_SCHEDULE` (opcionales)
4. Verificá que exista **`AzureWebJobsStorage`** apuntando a la storage correcta.
5. **Save**.

---

## Parte F — Publicar el código desde tu PC

1. Instalá **Azure CLI**: [https://learn.microsoft.com/cli/azure/install-azure-cli](https://learn.microsoft.com/cli/azure/install-azure-cli)
2. En terminal: `az login`
3. Desde la carpeta del proyecto:

```bash
npm install
func azure functionapp publish NOMBRE_DE_TU_FUNCTION_APP
```

Usá el `func` que viene en `node_modules` si no tenés Core Tools global (por ejemplo `npx func azure functionapp publish NOMBRE_DE_TU_FUNCTION_APP`).

Referencia: [https://learn.microsoft.com/azure/azure-functions/functions-run-local](https://learn.microsoft.com/azure/azure-functions/functions-run-local)

---

## Parte G — Probar en local (sin Azure, o antes de publicar)

### G.1. Arranque mínimo (solo HTTP)

```bash
npm install
npm run start:http
```

Dejá la terminal **abierta**.

### G.2. Health en el navegador

Abrí:

`http://localhost:7071/api/health`

Deberías ver JSON con `"ok": true`. Si ves **conexión rechazada**, el host no está corriendo o el puerto está ocupado.

### G.3. Puerto ocupado

Ejemplo con otro puerto:

```bash
npx func start --functions ingestSentinelIncident health --port 7075
```

Entonces probá `http://localhost:7075/api/health`.

### G.4. Probar `ingestSentinelIncident`

- Es **POST**, no se prueba con un simple GET en la barra de direcciones.
- Tiene **`authLevel: "function"`**: necesitás **`?code=...`** (clave de función).
- En **Azure** (después del deploy): portal → Function App → **Functions** → **ingestSentinelIncident** → **Function keys** / **Get function URL**.
- En local, la clave la gestiona Core Tools; muchos equipos prueban el POST **ya publicado** en Azure para simplificar.

Ejemplo de cuerpo mínimo (JSON):

```json
{
  "properties": {
    "title": "Prueba manual",
    "severity": "High",
    "description": "Incidente de prueba",
    "createdTimeUtc": "2026-04-08T12:00:00Z",
    "status": "Active"
  }
}
```

Con **Postman**: POST, URL con `code`, header `Content-Type: application/json`, body raw.

### G.5. Probar el timer (`pollDefenderAlerts`)

1. Configurá Graph (Parte B) y **Storage** válido (Parte C).
2. Ejecutá `npm start` y esperá el schedule (por defecto cada 5 minutos, configurable con `TIMER_SCHEDULE`).
3. Revisá logs en la terminal y nuevos incidentes en PagerDuty.

### G.6. Arranque completo

```bash
npm start
```

Incluye timer + HTTP; requiere **`AzureWebJobsStorage`** operativo si el timer está activo.

---

## Parte H — Probar en Azure (después del deploy)

1. **GET** `https://TU-APP.azurewebsites.net/api/health` (según tu código actual, sin clave).
2. **POST** a `https://TU-APP.azurewebsites.net/api/ingestSentinelIncident?code=CLAVE` con el JSON de prueba.
3. Verificá en PagerDuty el **Service** configurado en la Parte A.

---

## Parte I — Microsoft Sentinel (documento Sentinel → PagerDuty)

Sentinel no es un sitio aparte: se administra en [https://portal.azure.com/](https://portal.azure.com/).

1. Buscá **Microsoft Sentinel** en el portal.
2. Asociá o cread un **Log Analytics workspace** si hace falta.
3. **Data connectors** → **Microsoft 365 Defender** → conectá **incidents and alerts** según tu procedimiento interno.
4. **Automation** → reglas / **Playbooks** (Logic Apps): creá un flujo que ejecute **HTTP POST** a la URL de **`ingestSentinelIncident`** en tu Function App, incluyendo la **function key** en la query `code` (o el mecanismo de autenticación que elijas).
5. El **body** debe ser el objeto de incidente que exponga el conector (tu función acepta `body` o `body.incident`).

Intro: [https://learn.microsoft.com/azure/sentinel/overview](https://learn.microsoft.com/azure/sentinel/overview)

---

## Tabla rápida: ¿dónde me registro / qué uso?

| Necesidad | Dónde |
|-----------|--------|
| Incidentes y notificaciones on-call | [https://www.pagerduty.com/](https://www.pagerduty.com/) → consola [https://app.pagerduty.com/](https://app.pagerduty.com/) |
| Hospedar Functions, Storage, Sentinel | [https://portal.azure.com/](https://portal.azure.com/) |
| App y permisos para leer alertas (Graph) | **Microsoft Entra ID** en el portal Azure |
| Documentación Events API v2 | [https://developer.pagerduty.com/docs/events-api-v2/overview/](https://developer.pagerduty.com/docs/events-api-v2/overview/) |

---

## Variables de `local.settings.json` (referencia)

| Variable | Uso |
|----------|-----|
| `AzureWebJobsStorage` | Storage para el host y el timer (cadena real o Azurite). |
| `FUNCTIONS_WORKER_RUNTIME` | Debe ser `node`. |
| `PAGERDUTY_ROUTING_KEY` | Integration Key de PagerDuty. |
| `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET` | App registration para Graph (camino Defender). |
| `ALERT_FILTER_SEVERITIES` | Ej.: `high`. |
| `ALERT_FILTER_CLASSIFICATIONS` | Ej.: `truePositive`. |
| `ALERT_FILTER_STATUS_EXCLUDE` | Ej.: `resolved`. |
| `TIMER_SCHEDULE` | Expresión CRON del timer (default cada 5 min). |

Ejemplo base: archivo `local.settings.json.example` en este repositorio.

---

## Scripts útiles en `package.json`

| Comando | Descripción |
|---------|-------------|
| `npm start` | Levanta todas las funciones (incluye timer; requiere storage válido). |
| `npm run start:http` | Solo `health` e `ingestSentinelIncident` (cómodo para empezar). |

---

*Documento generado para el proyecto ITaaS. Ajustá nombres de recursos y permisos según las políticas de tu organización.*
