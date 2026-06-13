# @yourco/flow — Technical Specification

**Version:** 1.0  
**Status:** Approved for implementation  
**Companion:** [FINAL_PLAN.md](./FINAL_PLAN.md)  
**Last updated:** 2026-06-13

---

## Table of contents

1. [Conventions](#1-conventions)
2. [@yourco/flow-types](#2-yourcoflow-types)
3. [@yourco/flow (core)](#3-yourcoflow-core)
4. [@yourco/flow-runtime](#4-yourcoflow-runtime)
5. [HTTP adapters](#5-http-adapters)
6. [@yourco/flow-codegen](#6-yourcoflow-codegen)
7. [Manifest schema](#7-manifest-schema)
8. [Rule schema](#8-rule-schema)
9. [Scenario schema](#9-scenario-schema)
10. [@yourco/flow-bridge](#10-yourcoflow-bridge)
11. [@yourco/flow-studio](#11-yourcoflow-studio)
12. [Strip plugins](#12-strip-plugins)
13. [@yourco/flow-cli](#13-yourcoflow-cli)
14. [Security](#14-security)
15. [Error codes](#15-error-codes)

---

## 1. Conventions

| Item | Convention |
|------|------------|
| Org scope | `@yourco` (replace when npm org is registered) |
| Module format | ESM primary; CJS re-export via dual package `exports` map |
| TypeScript | `strict: true` internally; all packages ship `.d.ts` |
| IDs | `PascalCase` for endpoint IDs (`CreateOrder`); `kebab-case` for rule IDs |
| Paths | Route patterns use Express-style params (`/orders/:orderId`) |
| Timestamps | ISO 8601 UTC in JSON payloads |
| Versioning | Semver per package; manifest includes `specVersion` |

---

## 2. @yourco/flow-types

Zero runtime dependencies. Safe to import types in production type-only paths (`import type`).

### 2.1 `defineEndpoint`

```typescript
export function defineEndpoint<
  TRequest,
  TResponse,
  const TId extends string = string,
>(config: EndpointConfig<TRequest, TResponse, TId>): EndpointDefinition<TId, TRequest, TResponse>;

export interface EndpointConfig<TRequest, TResponse, TId extends string> {
  /** Stable identifier. Used by codegen, Studio, and bridge. */
  id: TId;
  method: HttpMethod;
  /** Path pattern, e.g. '/api/v1/orders/:orderId' */
  path: string;
  /** Phantom type attachment for request. */
  request: TRequest;
  /** Phantom type attachment for response. */
  response: TResponse;
  tags?: string[];
  description?: string;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface EndpointDefinition<TId extends string, TRequest, TResponse> {
  readonly id: TId;
  readonly method: HttpMethod;
  readonly path: string;
  readonly tags: readonly string[];
  readonly description?: string;
  readonly __types: { request: TRequest; response: TResponse };
}
```

`defineEndpoint` returns a **frozen const object**. In dev builds it registers with an internal weak registry for codegen discovery. In prod (after strip), the call is removed entirely.

### 2.2 Handler types

```typescript
export type FlowHandler<TRequest, TResponse> = (
  request: TRequest,
  ctx: FlowContext,
) => TResponse | Promise<TResponse> | FlowResult<TResponse>;

export type FlowResult<TResponse> =
  | { type: 'respond'; body: TResponse; status?: number; headers?: Record<string, string> }
  | { type: 'error'; status: number; body?: unknown }
  | { type: 'passthrough' };

export interface FlowContext {
  readonly session: FlowSession;
  readonly meta: EndpointMeta;
  readonly request: NormalizedRequest;
  readonly utils: FlowUtils;
  respond(body: unknown, init?: ResponseInit): FlowResult<never>;
  error(status: number, body?: unknown): FlowResult<never>;
  passthrough(): FlowResult<never>;
  log(level: 'debug' | 'info' | 'warn', message: string, data?: unknown): void;
}

export interface FlowSession {
  readonly id: string;
  get<T = unknown>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  delete(key: string): boolean;
  clear(): void;
  toJSON(): Record<string, unknown>;
}

export interface FlowUtils {
  uuid(): string;
  now(): string;
  delay(ms: number): Promise<void>;
  randomInt(min: number, max: number): number;
}
```

---

## 3. @yourco/flow (core)

### 3.1 Public API

```typescript
export interface FlowInstance {
  init(options: FlowInitOptions): void;
  destroy(): void;
  readonly registry: FlowRegistry;
  readonly session: FlowSession;
  readonly scenarios: ScenarioManager;
  intercept<TReq, TRes>(endpointId: string, handler: FlowHandler<TReq, TRes>): () => void;
  registerEndpoint(def: EndpointDefinition<string, unknown, unknown>): void;
  registerAxios(instance: AxiosLike, label?: string): () => void;
}

export interface FlowInitOptions {
  enabled?: boolean;
  manifest?: string | Manifest;
  bridge?: BridgeConfig | false;
  baseUrl?: string;
  onTraffic?: (event: TrafficEvent) => void;
}

export interface BridgeConfig {
  port?: number;          // default 9321
  host?: string;          // default '127.0.0.1'; use '0.0.0.0' for RN devices
  authToken?: string;     // auto-generated if omitted
}

export const flow: FlowInstance;
```

### 3.2 FlowRegistry

```typescript
export interface FlowRegistry {
  registerEndpoint(def: EndpointDefinition<string, unknown, unknown>): void;
  registerRule(rule: Rule, source: RuleSource): void;
  unregisterRule(ruleId: string): void;
  registerHandler(endpointId: string, handler: FlowHandler<unknown, unknown>, source: RuleSource): () => void;
  resolve(request: NormalizedRequest): Promise<ResolutionResult>;
  listEndpoints(): EndpointMeta[];
  listRules(filter?: { endpointId?: string }): Rule[];
}

export type RuleSource = 'studio' | 'code' | 'scenario';

export interface ResolutionResult {
  outcome: 'mock' | 'passthrough' | 'error';
  response?: NormalizedResponse;
  matchedRule?: Rule;
  handler?: FlowHandler<unknown, unknown>;
  durationMs: number;
}
```

### 3.3 Request normalization

```typescript
export interface NormalizedRequest {
  id: string;
  method: string;
  url: string;
  path: string;
  pathParams: Record<string, string>;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body: unknown;
  client: 'fetch' | 'axios';
  timestamp: string;
}

export interface NormalizedResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}
```

### 3.4 Matcher

Matching pipeline for each request:

1. Parse URL → extract `path`, `query`, `pathParams` against registered endpoint path patterns.
2. Filter candidates by `method` + path match.
3. Collect rules from all sources for matched `endpointId`.
4. Evaluate rule `match` conditions against request.
5. Sort by tier (studio > code > scenario), then `priority` DESC, then `updatedAt` DESC.
6. Execute winner: template render, handler call, or passthrough.

Path matching uses compiled regex from patterns like `/api/v1/orders/:orderId`.

### 3.5 Template engine

Used by Studio rules and scenarios. Supported expressions:

| Expression | Returns |
|------------|---------|
| `{{ uuid() }}` | Random UUID v4 string |
| `{{ now() }}` | ISO 8601 timestamp |
| `{{ session.<key> }}` | Session variable |
| `{{ randomInt(min, max) }}` | Integer |
| `{{ body.<path> }}` | Request body field (lodash-style path) |
| `{{ query.<key> }}` | Query parameter |

Templates apply recursively to objects and arrays.

### 3.6 ScenarioManager

```typescript
export interface ScenarioManager {
  load(scenario: Scenario): void;
  unload(scenarioId: string): void;
  activate(scenarioId: string): void;
  deactivate(): void;
  active(): Scenario | null;
  list(): Scenario[];
}
```

Scenarios expand into runtime rules on activation. Deactivation removes generated rules but preserves manually created Studio rules.

---

## 4. @yourco/flow-runtime

Thin orchestration layer. Default export initializes fetch + axios adapters.

```typescript
import { flow } from '@yourco/flow';
import { installFetchAdapter } from '@yourco/flow-adapter-fetch';
import { installAxiosAdapter } from '@yourco/flow-adapter-axios';

export { flow };

export function flowInit(options: FlowInitOptions): void {
  flow.init(options);
  installFetchAdapter(flow.registry);
  installAxiosAdapter(flow.registry);
}
```

`@yourco/flow-runtime` re-exports `flow` and calls adapter install on `init()`.

---

## 5. HTTP adapters

### 5.1 Shared contract

```typescript
export interface FlowAdapter {
  readonly id: 'fetch' | 'axios';
  install(registry: FlowRegistry): void;
  uninstall(): void;
}
```

### 5.2 fetch adapter (`@yourco/flow-adapter-fetch`)

**Install behavior:**

1. Store `const originalFetch = globalThis.fetch`.
2. Replace `globalThis.fetch` with wrapped function.
3. Wrapper builds `NormalizedRequest`, calls `registry.resolve()`.
4. On `mock`: return `new Response(JSON.stringify(body), { status, headers })`.
5. On `passthrough`: call `originalFetch`.
6. On `error`: return error Response.

**Supported input types:** `string | URL | Request` (standard fetch API).

**Body parsing:**

- `Content-Type: application/json` → `JSON.parse`
- `multipart/form-data` → parsed to object (flat fields v1)
- otherwise → string or ArrayBuffer

### 5.3 axios adapter (`@yourco/flow-adapter-axios`)

**Install behavior:**

1. Register request interceptor (priority: first).
2. Register response interceptor for passthrough path.
3. For mock: throw `FlowMockError` caught by response interceptor OR return synthetic response object (implementation uses axios cancel/mock response pattern).

**Instance registration:**

```typescript
flow.registerAxios(axios);                    // default instance
flow.registerAxios(apiClient, 'apiClient'); // named instance
```

Unregistered instances: emit `console.warn` once per instance in dev.

**Axios ↔ normalized request mapping:**

| axios | NormalizedRequest |
|-------|-------------------|
| `config.method` | `method` |
| `config.baseURL + config.url` | `url` |
| `config.headers` | `headers` |
| `config.data` | `body` |
| `'axios'` | `client` |

---

## 6. @yourco/flow-codegen

### 6.1 Configuration

```typescript
// flow.codegen.ts
import type { CodegenConfig } from '@yourco/flow-codegen';

const config: CodegenConfig = {
  endpoints: ['src/api/**/*.flow.ts'],
  output: 'flow/generated',
  manifestFile: 'manifest.json',
  interceptorsFile: 'interceptors.ts',
  typesFile: 'endpoint-types.ts',
};

export default config;
```

### 6.2 CLI

```bash
flow-codegen                    # generate
flow-codegen --check            # exit 1 if stale (CI)
flow-codegen --watch            # watch mode during dev
```

### 6.3 Discovery

Codegen uses `ts-morph` to find `defineEndpoint({ ... })` calls. Extracts:

- `id`, `method`, `path`, `tags`, `description`
- Request/response type names via `as` phantom type analysis
- Generates JSON Schema for manifest from TS types (interfaces only v1)

### 6.4 Generated files

**`flow/generated/interceptors.ts`**

```typescript
import type { FlowHandler } from '@yourco/flow-types';
import type { CreateOrderRequest, CreateOrderResponse } from '../../src/api/orders.flow';
import { flow } from '@yourco/flow';

export function interceptCreateOrder(
  handler: FlowHandler<CreateOrderRequest, CreateOrderResponse>,
): () => void {
  return flow.intercept('CreateOrder', handler);
}

export const CreateOrderMeta = {
  id: 'CreateOrder',
  method: 'POST',
  path: '/api/v1/orders',
} as const;
```

**`flow/generated/endpoint-types.ts`** — re-exports request/response types for convenience.

---

## 7. Manifest schema

**File:** `flow/generated/manifest.json`  
**`specVersion`:** `1`

```json
{
  "specVersion": "1",
  "generatedAt": "2026-06-13T12:00:00.000Z",
  "endpoints": [
    {
      "id": "CreateOrder",
      "method": "POST",
      "path": "/api/v1/orders",
      "tags": ["checkout"],
      "description": "Creates a new order",
      "schemas": {
        "request": {
          "type": "object",
          "properties": {
            "items": { "type": "array" },
            "paymentMethod": { "type": "string" }
          },
          "required": ["items", "paymentMethod"]
        },
        "response": {
          "type": "object",
          "properties": {
            "orderId": { "type": "string" },
            "status": { "type": "string", "enum": ["pending"] }
          },
          "required": ["orderId", "status"]
        }
      }
    }
  ]
}
```

Studio loads this file from the path configured in `flow.init({ manifest })` or via bridge `manifest:get` message.

---

## 8. Rule schema

**`specVersion`:** `1`

```json
{
  "id": "rule-create-order-card",
  "endpointId": "CreateOrder",
  "enabled": true,
  "priority": 100,
  "source": "studio",
  "description": "Mock card payment order creation",
  "match": {
    "body.paymentMethod": "card"
  },
  "respond": {
    "status": 200,
    "headers": { "Content-Type": "application/json" },
    "body": {
      "orderId": "{{ uuid() }}",
      "status": "pending"
    }
  },
  "capture": {
    "orderId": "response.body.orderId"
  },
  "delayMs": 0,
  "createdAt": "2026-06-13T12:00:00.000Z",
  "updatedAt": "2026-06-13T12:00:00.000Z"
}
```

### Field reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | yes | Unique rule ID |
| `endpointId` | string | yes | Must match manifest endpoint |
| `enabled` | boolean | yes | Soft toggle |
| `priority` | number | yes | Higher wins within same tier |
| `source` | string | yes | `studio` \| `code` \| `scenario` |
| `match` | object | no | Conditions; empty = match all |
| `respond` | object | no | Template response (Studio rules) |
| `capture` | object | no | Map response paths → session keys |
| `delayMs` | number | no | Artificial latency |
| `error` | object | no | `{ status, body }` instead of respond |

### Match operators (v1)

| Pattern | Meaning |
|---------|---------|
| `"field": "value"` | Strict equality |
| `"field": "{{ session.orderId }}"` | Template equality |
| `"field": { "$exists": true }` | Field present |
| `"field": { "$regex": "^ord_" }` | Regex match (string fields) |

---

## 9. Scenario schema

Studio-local for v1. Stored in Studio `localStorage` under key `yourco-flow-scenarios`.

**`specVersion`:** `1`

```json
{
  "id": "checkout-happy-path",
  "name": "Checkout Happy Path",
  "description": "Create order then complete payment",
  "steps": [
    {
      "id": "step-1",
      "endpointId": "CreateOrder",
      "match": {},
      "respond": {
        "body": { "orderId": "{{ uuid() }}", "status": "pending" }
      },
      "capture": { "orderId": "response.body.orderId" }
    },
    {
      "id": "step-2",
      "endpointId": "CompleteOrder",
      "match": {
        "body.orderId": "{{ session.orderId }}"
      },
      "respond": {
        "body": { "status": "completed", "paidAt": "{{ now() }}" }
      }
    }
  ],
  "resetSessionOnActivate": true,
  "createdAt": "2026-06-13T12:00:00.000Z"
}
```

### Activation semantics

1. If `resetSessionOnActivate`: `session.clear()`.
2. Expand each step into a `Rule` with `source: 'scenario'`.
3. Steps are enabled in order; a step disables after first match (one-shot) unless `repeatable: true`.
4. Deactivation removes scenario-generated rules.

---

## 10. @yourco/flow-bridge

### 10.1 Transport

| Property | Value |
|----------|-------|
| Protocol | WebSocket |
| Default URL | `ws://127.0.0.1:9321` |
| Message format | JSON |
| Max message size | 1 MB |

### 10.2 Connection handshake

**Client → Server (first message):**

```json
{
  "type": "auth",
  "token": "<authToken from flow.init()>",
  "client": "studio",
  "version": "1.0.0"
}
```

**Server → Client:**

```json
{ "type": "auth", "ok": true, "sessionId": "sess_xyz" }
```

Failure:

```json
{ "type": "auth", "ok": false, "error": "INVALID_TOKEN" }
```

### 10.3 Message catalog

All messages include `"id"` (correlation UUID) and `"type"`.

#### Server → Client (events)

| type | Payload | Description |
|------|---------|-------------|
| `manifest` | `{ manifest: Manifest }` | Full endpoint manifest |
| `rules` | `{ rules: Rule[] }` | Current rule set |
| `scenarios` | `{ scenarios: Scenario[] }` | Active scenarios (from Studio sync) |
| `session` | `{ session: Record<string, unknown> }` | Session variables |
| `traffic` | `{ event: TrafficEvent }` | Request/response log |
| `rule:changed` | `{ rule: Rule, action: 'upsert' \| 'delete' }` | Broadcast to other clients |

#### Client → Server (commands)

| type | Payload | Description |
|------|---------|-------------|
| `manifest:get` | `{}` | Request manifest |
| `rules:list` | `{}` | Request all rules |
| `rule:upsert` | `{ rule: Rule }` | Create/update rule; hot-applied |
| `rule:delete` | `{ ruleId: string }` | Delete rule |
| `scenario:activate` | `{ scenarioId: string }` | Activate scenario |
| `scenario:deactivate` | `{}` | Deactivate current scenario |
| `session:reset` | `{}` | Clear session |
| `session:get` | `{}` | Get session variables |

#### Ack pattern

```json
{ "type": "ack", "id": "<request-id>", "ok": true }
{ "type": "ack", "id": "<request-id>", "ok": false, "error": "RULE_NOT_FOUND" }
```

### 10.4 TrafficEvent

```json
{
  "id": "req_abc",
  "timestamp": "2026-06-13T12:00:00.000Z",
  "request": { "method": "POST", "path": "/api/v1/orders", "body": {} },
  "response": { "status": 200, "body": {} },
  "outcome": "mock",
  "matchedRuleId": "rule-create-order-card",
  "endpointId": "CreateOrder",
  "durationMs": 12
}
```

---

## 11. @yourco/flow-studio

### 11.1 Runtime

- Vite + React (Studio's own stack; not a consumer concern)
- Default port: **9322**
- Started by: `npx @yourco/flow-cli studio`

### 11.2 Local storage keys

| Key | Content |
|-----|---------|
| `yourco-flow:connection` | `{ bridgeUrl, token }` |
| `yourco-flow:rules` | `Rule[]` (Studio-authored; synced to bridge on connect) |
| `yourco-flow:scenarios` | `Scenario[]` |
| `yourco-flow:ui` | UI preferences |

On connect, Studio pushes stored rules to bridge via `rule:upsert` for each rule.

### 11.3 Screen specifications

#### Connect

- Fields: Bridge URL (default `ws://127.0.0.1:9321`), Auth token
- Token hint: "Printed in dev console on app start"
- Status indicator: connected / disconnected / auth failed

#### Endpoints

- Table: ID, method, path, tags
- Detail drawer: request/response JSON Schema (read-only), example payload

#### Rules

- CRUD rules per endpoint
- JSON editor for `match`, `respond.body`, `capture`
- Toggle enabled, slider for `delayMs`, numeric `priority`
- "Apply" sends `rule:upsert` — immediate effect

#### Scenarios

- List/create/edit scenarios (localStorage)
- Step builder: pick endpoint → configure match/respond/capture
- Activate/deactivate buttons

#### Session

- Key-value table of `session` variables (live via `session` events)
- "Reset session" button → `session:reset`

#### Traffic

- Live table: time, method, path, outcome (mock/passthrough), duration
- Row expand: full request/response bodies, matched rule ID

---

## 12. Strip plugins

### 12.1 Goals

Remove from production bundles:

- All imports from `@yourco/flow*`
- `flow.dev.ts` and dynamic imports thereof
- `defineEndpoint(...)` call expressions
- Generated `intercept*` invocations in dev-only files

### 12.2 @yourco/flow-strip-babel

**Target:** Webpack, Vite (via esbuild/babel), CRA.

```javascript
// babel.config.js (production only)
module.exports = {
  plugins: process.env.NODE_ENV === 'production'
    ? ['@yourco/flow-strip-babel']
    : [],
};
```

**Transforms:**

| AST pattern | Action |
|-------------|--------|
| `import ... from '@yourco/flow...'` | Remove statement |
| `import './flow.dev'` | Remove statement |
| `defineEndpoint({...})` | Replace with `void 0` |
| `interceptCreateOrder(handler)` | Remove if in file matching `**/flow.dev.ts` or `**/flow/**` |

**File allowlist (never strip):**

- `*.flow.ts` may remain if only exporting types + `defineEndpoint` — strip removes `defineEndpoint` call, keeps `export interface`.

### 12.3 @yourco/flow-strip-metro

Metro transformer with identical logic. Applied via:

```javascript
// metro.config.js
const { flowStripMetro } = require('@yourco/flow-strip-metro');

module.exports = {
  transformer: {
    babelTransformerPath: flowStripMetro(/* prod check */),
  },
};
```

### 12.4 Verification

`@yourco/flow-cli` provides:

```bash
flow verify-strip --bundle ./dist/assets/index.js
# exits 1 if any @yourco/flow string or flow.dev references found
```

---

## 13. @yourco/flow-cli

```bash
flow codegen [--check] [--watch]
flow studio [--port 9322]
flow verify-strip --bundle <path>
```

| Command | Description |
|---------|-------------|
| `codegen` | Run `@yourco/flow-codegen` with `flow.codegen.ts` |
| `studio` | Start Studio dev server on port 9322 |
| `verify-strip` | Assert prod bundle is Flow-free |

---

## 14. Security

| Threat | Mitigation |
|--------|------------|
| Unauthorized local rule injection | Bridge requires auth token; bind to `127.0.0.1` by default on web |
| Prod mock activation | Strip plugins remove all Flow code |
| Sensitive data in traffic log | Studio local-only; traffic not persisted to disk v1 |
| RN device on LAN | Token required; document VPN/trusted network |
| XSS via Studio templates | Templates are not `eval`; JSON-path + whitelisted helpers only |

---

## 15. Error codes

| Code | Meaning |
|------|---------|
| `INVALID_TOKEN` | Bridge auth failed |
| `ENDPOINT_NOT_FOUND` | `endpointId` not in manifest |
| `RULE_NOT_FOUND` | Delete target missing |
| `SCENARIO_NOT_FOUND` | Activate target missing |
| `MANIFEST_STALE` | Codegen check failed |
| `DOUBLE_INIT` | `flow.init()` called twice |
| `ADAPTER_ALREADY_INSTALLED` | fetch patched twice |
| `TEMPLATE_ERROR` | Template expression failed |
| `HANDLER_THROW` | Code interceptor threw (logged; optional 500 mock) |

---

## Appendix A: File layout (consumer project)

```
my-app/
├── flow.codegen.ts
├── flow.dev.ts                 # dev only; stripped in prod
├── flow/
│   └── generated/
│       ├── manifest.json
│       ├── interceptors.ts
│       └── endpoint-types.ts
├── src/
│   ├── index.tsx               # prod entry (no flow imports)
│   ├── index.dev.tsx           # dev entry: import '../flow.dev'
│   └── api/
│       ├── orders.ts           # plain types (optional split)
│       └── orders.flow.ts      # defineEndpoint + types
└── package.json
```

## Appendix B: Init sequence diagram

```
App (dev)                flow-runtime           bridge              Studio
   │                          │                   │                   │
   │── import flow.dev ──────►│                   │                   │
   │── flow.init() ──────────►│                   │                   │
   │                          │── install fetch ──│                   │
   │                          │── install axios ──│                   │
   │                          │── start bridge ──►│                   │
   │◄── log token ────────────│                   │                   │
   │                          │                   │◄── WS connect ────│
   │                          │                   │◄── auth ──────────│
   │                          │                   │── auth ok ───────►│
   │                          │                   │◄── rule:upsert ───│
   │                          │◄── register rule ─│                   │
   │── fetch /orders ────────►│                   │                   │
   │◄── mock response ────────│                   │                   │
   │                          │── traffic event ─►│── traffic ───────►│
```

## Appendix C: Package `exports` map (example)

```json
{
  "name": "@yourco/flow",
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs",
      "types": "./dist/index.d.ts"
    }
  },
  "sideEffects": false
}
```

`@yourco/flow-runtime` sets `"sideEffects": true` (adapter install).

---

*End of technical specification.*
