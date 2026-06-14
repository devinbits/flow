export interface Manifest {
  specVersion: string;
  generatedAt: string;
  endpoints: ManifestEndpoint[];
}

export interface ManifestEndpoint {
  id: string;
  method: string;
  path: string;
  tags: string[];
  description?: string;
  schemas?: {
    request?: Record<string, unknown>;
    response?: Record<string, unknown>;
  };
}
