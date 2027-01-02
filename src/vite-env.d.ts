/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' in end-to-end test builds: enables the ?seed= URL parameter. */
  readonly VITE_E2E?: string;
  /** The relay for shared tables (wss://…, or `same-origin`). Builds without it have no shared tables and no network access. */
  readonly VITE_RELAY_URL?: string;
}
