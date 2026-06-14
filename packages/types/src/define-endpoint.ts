import type { EndpointConfig, EndpointDefinition } from './endpoint';

// Internal registry for codegen discovery (dev only)
const endpointRegistry = new Set<EndpointDefinition<string, unknown, unknown>>();

export function defineEndpoint<
  TRequest,
  TResponse,
  const TId extends string = string,
>(config: EndpointConfig<TRequest, TResponse, TId>): EndpointDefinition<TId, TRequest, TResponse> {
  const definition: EndpointDefinition<TId, TRequest, TResponse> = Object.freeze({
    id: config.id,
    method: config.method,
    path: config.path,
    tags: Object.freeze(config.tags ?? []),
    description: config.description,
    __types: {} as { request: TRequest; response: TResponse },
  });

  endpointRegistry.add(definition as EndpointDefinition<string, unknown, unknown>);

  return definition;
}

/** @internal Used by codegen only */
export function getRegisteredEndpoints(): ReadonlySet<EndpointDefinition<string, unknown, unknown>> {
  return endpointRegistry;
}
