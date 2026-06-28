import { contextBridge, ipcRenderer } from "electron";
import type { AuthState, EngineEvent, RunConfig } from "../shared/types";

const api = {
  // Facebook embedded view control
  connectFacebook: (): Promise<void> => ipcRenderer.invoke("fb:connect"),
  setBrowserVisible: (visible: boolean): Promise<void> =>
    ipcRenderer.invoke("fb:setVisible", visible),
  setResultsOpen: (open: boolean): Promise<void> =>
    ipcRenderer.invoke("fb:setResultsOpen", open),
  navigateHome: (): Promise<void> => ipcRenderer.invoke("fb:navigateHome"),
  getAuthState: (): Promise<AuthState> => ipcRenderer.invoke("fb:getAuthState"),
  getProfileId: (): Promise<string | null> => ipcRenderer.invoke("fb:getProfileId"),

  // Engine control
  run: (config: RunConfig): Promise<void> => ipcRenderer.invoke("engine:run", config),
  stop: (): Promise<void> => ipcRenderer.invoke("engine:stop"),
  decide: (keep: boolean): Promise<void> => ipcRenderer.invoke("engine:decide", keep),

  // Events main -> renderer
  onEngineEvent: (handler: (event: EngineEvent) => void): (() => void) => {
    const listener = (_e: unknown, event: EngineEvent) => handler(event);
    ipcRenderer.on("engine:event", listener);
    return () => ipcRenderer.removeListener("engine:event", listener);
  }
};

contextBridge.exposeInMainWorld("redact", api);

export type RedactApi = typeof api;
