import type { RedactApi } from "../../preload";

declare global {
  interface Window {
    redact: RedactApi;
  }
}

export {};
