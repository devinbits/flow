export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface EndpointConfig<TRequest, TResponse, TId extends string> {
  id: TId;
  method: HttpMethod;
  path: string;
  request: TRequest;
  response: TResponse;
  tags?: string[];
  description?: string;
}

export interface EndpointDefinition<TId extends string, TRequest, TResponse> {
  readonly id: TId;
  readonly method: HttpMethod;
  readonly path: string;
  readonly tags: readonly string[];
  readonly description?: string;
  readonly __types: { request: TRequest; response: TResponse };
}
