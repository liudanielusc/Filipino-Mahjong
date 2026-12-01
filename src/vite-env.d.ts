/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' in end-to-end test builds: enables the ?seed= URL parameter. */
  readonly VITE_E2E?: string;
}
