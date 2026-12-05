/** The settings the pages read once, at start-up. */
export interface AppConfig {
  readonly slotGateUrl: string;
}

const localGateway = 'http://localhost:8080';

export function readConfig(env: { readonly VITE_SLOTGATE_URL?: string | undefined }): AppConfig {
  return { slotGateUrl: env.VITE_SLOTGATE_URL || localGateway };
}
