/// <reference types="vite/client" />

// No variables are read from import.meta.env: Vite inlines them into the
// build, so API keys must never be passed that way. Keys are saved in the
// app (Settings → Language model providers) and encrypted with the
// operating system's secure storage.
interface ImportMetaEnv {}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
