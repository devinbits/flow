# @yourco/flow — Final Plan

**Version:** 1.0  
**Status:** Approved for implementation  
**Last updated:** 2026-06-13

---

## 1. Executive summary

`@yourco/flow` is a **TypeScript-first, framework-agnostic JavaScript library** for intercepting, mocking, and orchestrating HTTP traffic in **browser and React Native** client applications. It enables repeatable, stateful API flow testing (e.g. create order → complete order with captured `orderId`) without restarting the app.

The system comprises:

- A **core runtime** that patches `fetch` and `axios` in development
- **`defineEndpoint`** metadata + **codegen** for fully typed interceptors
- A **local web Studio** (`localhost:9322`) connected to the running app via a **WebSocket bridge** for live rule editing
- **Build-time strip plugins** that remove all Flow code from production bundles

React hooks and server-side (Node/SSR) mocking are **out of scope** for v1–v2.

> **Org scope:** All packages publish under `@yourco/*`. Replace `@yourco` with the real npm org name when it is registered.

---

## 2. Goals and non-goals

### Goals

| # | Goal |
|---|------|
| G1 | Intercept `fetch` and `axios` requests in browser and RN dev builds |
| G2 | Return typed mock responses with custom handler logic |
| G3 | Support stateful multi-step flows (capture variables across requests) |
| G4 | Edit rules and scenarios live in Studio without app restart or rebundle |
| G5 | Generate typed `intercept*` functions from `defineEndpoint` declarations |
| G6 | Strip 100% of Flow code from production bundles |
| G7 | Ship as scalable NPM monorepo with clear package boundaries |

### Non-goals (v1–v2)

| # | Non-goal |
|---|----------|
| NG1 | React / Vue / Angular-specific APIs (hooks, providers) |
| NG2 | Node.js, SSR, or server-side HTTP mocking |
| NG3 | Service Worker–based interception |
| NG4 | Hosted / remote Studio (local-only for v1) |
| NG5 | Git-versioned scenario YAML (Studio-local storage for v1) |
| NG6 | OpenAPI import, traffic recording (future phases) |

---

## 3. Target users and use cases

### Primary users

- **Frontend engineers** — annotate endpoints, write code interceptors for complex logic
- **QA engineers** — use Studio to toggle rules, run repeatable checkout/payment flows, reset session state

### Canonical use case

```
1. POST /api/v1/orders        → returns { orderId: "ord_abc" }
2. POST /api/v1/orders/complete → body: { orderId: "ord_abc" } → returns { status: "completed" }
```

QA activates a Studio scenario, exercises the UI multiple times, resets session between runs — no code changes, no restart.

---

## 4. Package architecture

```
@yourco/flow-monorepo/
├── packages/
│   ├── types/                 @yourco/flow-types         defineEndpoint, FlowHandler, FlowContext
│   ├── core/                  @yourco/flow               registry, matcher, session, rules, templates
│   ├── runtime/               @yourco/flow-runtime        adapter orchestration, flow.init()
│   ├── adapter-fetch/         @yourco/flow-adapter-fetch
│   ├── adapter-axios/         @yourco/flow-adapter-axios
│   ├── codegen/               @yourco/flow-codegen
│   ├── bridge/                @yourco/flow-bridge          WebSocket server (in-app, dev only)
│   ├── studio/                @yourco/flow-studio          local web UI
│   ├── cli/                   @yourco/flow-cli
│   ├── strip-babel/           @yourco/flow-strip-babel     web prod strip
│   └── strip-metro/           @yourco/flow-strip-metro     RN prod strip
```

### Dependency graph

```
@yourco/flow-types          (zero runtime deps)
       │
       ▼
@yourco/flow                (core engine)
       │
       ├── @yourco/flow-adapter-fetch
       ├── @yourco/flow-adapter-axios
       │
       ▼
@yourco/flow-runtime        (bundles adapters, exports flow.init)

@yourco/flow-codegen        (devDep; reads types + source)
@yourco/flow-bridge         (devDep; peers @yourco/flow)
@yourco/flow-studio         (devDep; standalone Vite app)
@yourco/flow-cli            (devDep; orchestrates codegen + studio)
@yourco/flow-strip-babel    (devDep; build plugin)
@yourco/flow-strip-metro    (devDep; build plugin)
```

### Consumer install

```bash
npm install -D \
  @yourco/flow \
  @yourco/flow-runtime \
  @yourco/flow-adapter-fetch \
  @yourco/flow-adapter-axios \
  @yourco/flow-types \
  @yourco/flow-codegen \
  @yourco/flow-cli \
  @yourco/flow-bridge \
  @yourco/flow-strip-babel    # web projects
  @yourco/flow-strip-metro    # RN projects (instead of babel strip)
```

---

## 5. Developer workflow

### 5.1 One-time setup

1. Install packages (see above).
2. Add `flow.codegen.ts` config.
3. Add strip plugin to Vite/Webpack or Metro config.
4. Create dev-only bootstrap file `flow.dev.ts`.
5. Import `flow.dev.ts` from app entry **only in development**.

### 5.2 Endpoint authoring

Define request/response types and endpoint metadata side by side:

```typescript
// src/api/orders.flow.ts
import { defineEndpoint } from '@yourco/flow-types';

export interface CreateOrderRequest { /* ... */ }
export interface CreateOrderResponse { orderId: string; status: 'pending' }

export const CreateOrder = defineEndpoint({
  id: 'CreateOrder',
  method: 'POST',
  path: '/api/v1/orders',
  request: {} as CreateOrderRequest,
  response: {} as CreateOrderResponse,
  tags: ['checkout'],
});
```

Run codegen:

```bash
npx @yourco/flow-cli codegen
```

### 5.3 Dev bootstrap

```typescript
// flow.dev.ts
import { flow } from '@yourco/flow-runtime';

flow.init({
  bridge: { port: 9321 },
  manifest: './flow/generated/manifest.json',
});
```

### 5.4 Interception (code)

```typescript
// flow.dev.ts or flow/handlers.ts
import { interceptCreateOrder, interceptCompleteOrder } from './generated/interceptors';

interceptCreateOrder(async (req, ctx) => {
  const orderId = ctx.utils.uuid();
  ctx.session.set('orderId', orderId);
  return { orderId, status: 'pending' };
});
```

### 5.5 Interception (Studio)

1. Start app in dev mode (bridge listens on `localhost:9321`).
2. Open Studio at `http://localhost:9322`.
3. Connect with the token printed in the dev console.
4. Edit rules → changes apply immediately on the next request.
5. Reset session between test runs.

### 5.6 Production build

Strip plugins remove all `@yourco/flow*` imports and dev entry points. Production bundles contain **zero** Flow code and use native `fetch`/`axios` only.

---

## 6. Studio (v1)

| Property | Value |
|----------|-------|
| URL | `http://localhost:9322` |
| Hosting | Local only; started via `npx @yourco/flow-cli studio` |
| Storage | Browser `localStorage` + in-memory; **not** committed to git |
| Bridge | WebSocket to app at `ws://localhost:9321` |

### v1 screens

| Screen | Function |
|--------|----------|
| **Connect** | Enter bridge URL + auth token |
| **Endpoints** | Browse codegen manifest (read-only schemas) |
| **Rules** | Create/edit/delete per-endpoint mock rules |
| **Scenarios** | Multi-step flows with capture (Studio-local) |
| **Session** | View variables, reset session |
| **Traffic** | Live request log (mocked vs passthrough) |

---

## 7. Rule priority and conflict resolution

When a request matches multiple handlers, resolution order is:

1. **Studio active rules** (highest priority; live overrides)
2. **Code-registered interceptors** (`intercept*` calls)
3. **Active Studio scenario steps**
4. **Passthrough** to real network (default)

Within the same tier, higher `priority` number wins. Ties break by most recently updated.

---

## 8. Production safety

| Mechanism | Purpose |
|-----------|---------|
| Dev-only entry split (`flow.dev.ts`) | Flow never imported in prod entry |
| `@yourco/flow-strip-babel` / `strip-metro` | AST removal of Flow imports and `defineEndpoint` side effects |
| Lint rule (recommended) | Ban `@yourco/flow*` imports outside `*.flow.ts`, `flow.dev.ts`, tests |
| Bridge auth token | Prevents unauthorized local rule injection |
| `__DEV__` / `process.env.NODE_ENV` guard | Secondary safety net; not relied upon alone |

---

## 9. Phased roadmap

### Phase 1 — MVP (exit criteria)

**Scope:**

- `@yourco/flow` core: registry, matcher, session, template engine, rule engine
- `@yourco/flow-adapter-fetch` + `@yourco/flow-adapter-axios`
- `@yourco/flow-types` + `@yourco/flow-codegen`
- `@yourco/flow-bridge` with hot rule sync
- `@yourco/flow-studio` (Connect, Endpoints, Rules, Session, Traffic)
- `@yourco/flow-strip-babel` + `@yourco/flow-strip-metro` (minimal)
- `@yourco/flow-cli` (`codegen`, `studio`)

**Exit criteria:**

- [ ] CreateOrder → CompleteOrder flow works via Studio without restart
- [ ] Session reset allows unlimited repeat runs
- [ ] Works in browser and RN dev builds
- [ ] Production build contains zero Flow bytes (verified by bundle analyzer)
- [ ] `flow codegen --check` fails CI when manifest is stale

### Phase 2 — Scenarios and polish

- Scenario builder UI (multi-step, capture, depends-on)
- Template helpers (`uuid`, `now`, `session.*`, `faker.*` subset)
- Import/export scenarios as JSON (file download; still Studio-local by default)
- Improved traffic diff view (expected vs actual body)

### Phase 3 — Ecosystem

- OpenAPI → `defineEndpoint` scaffolding generator
- Record real traffic → suggest Studio rules
- axios multi-instance auto-discovery improvements
- Optional `@yourco/flow-react` hooks (only if demand; not committed)

---

## 10. Decisions log

| Date | Decision |
|------|----------|
| 2026-06-13 | Framework-agnostic JS library; React hooks deferred indefinitely |
| 2026-06-13 | TS-first; `defineEndpoint` annotation style |
| 2026-06-13 | fetch + axios adapters in v1 |
| 2026-06-13 | Studio live editing without restart; bridge in Phase 1 |
| 2026-06-13 | Browser + RN client only; no Node/SSR |
| 2026-06-13 | Org scope `@yourco/*` (placeholder) |
| 2026-06-13 | Studio local-only at `localhost:9322` for v1 |
| 2026-06-13 | Scenarios Studio-local only for v1 (no git commit) |
| 2026-06-13 | Hard prod strip via Babel/Metro plugins |

---

## 11. Risks and mitigations

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| fetch patch conflicts with other libs | Medium | Single install guard; detect double-patch; document init order |
| axios custom instances not intercepted | High | `flow.registerAxios(instance)` API; warn on unregistered instances |
| RN physical device can't reach bridge | Medium | Bind `0.0.0.0`; document `adb reverse` and LAN IP |
| Strip plugin misses edge import | Medium | Lint rules + bundle analyzer CI check |
| Studio rules diverge from code handlers | Low | Priority system; Studio overrides documented |
| Codegen drift | Medium | `flow codegen --check` in CI |

---

## 12. Success metrics

| Metric | Target |
|--------|--------|
| Time to first mock | < 15 minutes from install |
| Rule change latency | < 100 ms (no restart) |
| Prod bundle overhead | 0 bytes |
| Typed handler coverage | 100% of codegen endpoints |
| Session reset | Instant (< 50 ms) |

---

## 13. Related documents

- [TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md) — API surfaces, schemas, wire protocol, strip behavior

---

## 14. Glossary

| Term | Definition |
|------|------------|
| **Endpoint** | A typed API operation defined via `defineEndpoint` |
| **Rule** | A matcher + response template or handler for an endpoint |
| **Scenario** | Ordered steps across multiple endpoints with capture |
| **Session** | In-memory variable store (`orderId`, etc.) for a test run |
| **Bridge** | In-app WebSocket server connecting runtime to Studio |
| **Passthrough** | Forward request to real network unmodified |
| **Strip** | Build-time removal of Flow code from production bundles |
