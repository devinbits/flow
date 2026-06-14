export type MockLabErrorCode =
  | 'INVALID_TOKEN'
  | 'ENDPOINT_NOT_FOUND'
  | 'RULE_NOT_FOUND'
  | 'SCENARIO_NOT_FOUND'
  | 'MANIFEST_STALE'
  | 'DOUBLE_INIT'
  | 'ADAPTER_ALREADY_INSTALLED'
  | 'TEMPLATE_ERROR'
  | 'HANDLER_THROW'
  | 'SPEC_VERSION_TOO_OLD'
  | 'SPEC_VERSION_TOO_NEW';

export class MockLabError extends Error {
  constructor(
    public readonly code: MockLabErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(`[mock-lab] ${code}: ${message}`);
    this.name = 'MockLabError';
  }
}
