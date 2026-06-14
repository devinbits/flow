export interface Scenario {
  id: string;
  name: string;
  description?: string;
  steps: ScenarioStep[];
  resetSessionOnActivate: boolean;
  createdAt: string;
}

export interface ScenarioStep {
  id: string;
  endpointId: string;
  match?: Record<string, unknown>;
  respond?: {
    status?: number;
    headers?: Record<string, string>;
    body?: unknown;
  };
  capture?: Record<string, string>;
  dependsOn?: string;
  repeatable?: boolean;
}
