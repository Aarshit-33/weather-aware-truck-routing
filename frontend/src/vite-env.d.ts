/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the Django API. Leave empty when it is served from the same address. */
  readonly VITE_API_URL?: string;
}
