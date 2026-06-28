import { join } from "node:path";
import { app, BrowserWindow, BrowserView, ipcMain, session } from "electron";
import inpageSource from "./engine/inpage.js?raw";
import { Orchestrator } from "./engine/orchestrator";
import { FACEBOOK_HOME_URL } from "./engine/facebook";
import { RESULTS_PANEL_WIDTH, SIDEBAR_WIDTH, TOPBAR_HEIGHT } from "../shared/layout";
import type { AuthState, EngineEvent, RunConfig } from "../shared/types";

const FB_PARTITION = "persist:facebook";

let win: BrowserWindow | null = null;
let fbView: BrowserView | null = null;
let orchestrator: Orchestrator | null = null;

let browserVisible = false;
let resultsOpen = false;
let fbLoadedOnce = false;

function applyBounds() {
  if (!win || !fbView) return;
  if (!browserVisible) {
    fbView.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    return;
  }
  const [w, h] = win.getContentSize();
  const right = resultsOpen ? RESULTS_PANEL_WIDTH : 0;
  fbView.setBounds({
    x: SIDEBAR_WIDTH,
    y: TOPBAR_HEIGHT,
    width: Math.max(0, w - SIDEBAR_WIDTH - right),
    height: Math.max(0, h - TOPBAR_HEIGHT)
  });
}

function emitToRenderer(event: EngineEvent) {
  win?.webContents.send("engine:event", event);
}

async function ensureFbLoaded() {
  if (!fbView) return;
  if (!fbLoadedOnce) {
    await fbView.webContents.loadURL(FACEBOOK_HOME_URL).catch(() => {});
    fbLoadedOnce = true;
  }
}

async function readProfileId(): Promise<string | null> {
  try {
    const cookies = await session
      .fromPartition(FB_PARTITION)
      .cookies.get({ name: "c_user" });
    const cookie = cookies.find((c) => c.domain?.includes("facebook.com")) ?? cookies[0];
    return cookie?.value ?? null;
  } catch {
    return null;
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: "#0a0a0b",
    title: "Vanish (Facebook POC)",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  fbView = new BrowserView({
    webPreferences: {
      partition: FB_PARTITION,
      contextIsolation: true,
      sandbox: true
    }
  });
  win.addBrowserView(fbView);
  fbView.setBounds({ x: 0, y: 0, width: 0, height: 0 });

  win.on("resize", applyBounds);

  const rendererUrl = process.env["ELECTRON_RENDERER_URL"];
  if (rendererUrl) {
    win.loadURL(rendererUrl);
  } else {
    win.loadFile(join(__dirname, "../renderer/index.html"));
  }

  win.on("closed", () => {
    win = null;
    fbView = null;
  });
}

function registerIpc() {
  ipcMain.handle("fb:connect", async () => {
    browserVisible = true;
    applyBounds();
    await ensureFbLoaded();
  });

  ipcMain.handle("fb:setVisible", (_e, visible: boolean) => {
    browserVisible = Boolean(visible);
    applyBounds();
  });

  ipcMain.handle("fb:setResultsOpen", (_e, open: boolean) => {
    resultsOpen = Boolean(open);
    applyBounds();
  });

  ipcMain.handle("fb:navigateHome", async () => {
    await ensureFbLoaded();
    await fbView?.webContents.loadURL(FACEBOOK_HOME_URL).catch(() => {});
  });

  ipcMain.handle("fb:getAuthState", async (): Promise<AuthState> => {
    if (!fbView) return "unavailable";
    await ensureFbLoaded();
    try {
      const installed = await fbView.webContents.executeJavaScript(
        "(window.__fbCleaner && window.__fbCleaner.__installed) ? 'yes' : 'no'"
      );
      if (installed !== "yes") {
        await fbView.webContents.executeJavaScript(inpageSource);
      }
      const stateValue = await fbView.webContents.executeJavaScript(
        "window.__fbCleaner.authState()"
      );
      return stateValue as AuthState;
    } catch {
      return "unavailable";
    }
  });

  ipcMain.handle("fb:getProfileId", () => readProfileId());

  ipcMain.handle("engine:run", async (_e, config: RunConfig) => {
    if (!fbView) return;
    if (orchestrator?.isRunning) return;
    browserVisible = true;
    resultsOpen = true;
    applyBounds();
    await ensureFbLoaded();
    const profileId = await readProfileId();
    orchestrator = new Orchestrator(fbView.webContents, emitToRenderer);
    // Fire and forget; progress/errors stream back as engine events.
    void orchestrator.run(config, profileId ?? undefined);
  });

  ipcMain.handle("engine:stop", () => {
    orchestrator?.stop();
  });

  ipcMain.handle("engine:decide", (_e, keep: boolean) => {
    orchestrator?.decide(Boolean(keep));
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
