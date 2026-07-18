/**
 * AudioNet — Electron main process.
 *
 * Responsibilities are intentionally small: open a window pointing at either
 * the Vite dev server (VITE_DEV=1) or the built dist/ bundle, and optionally
 * spawn the Python backend (AUDIONET_SPAWN_BACKEND=1) so the desktop app is
 * self-contained. All networking logic lives in the Python process; the UI
 * talks to it over HTTP/WebSocket on localhost.
 */
import { app, BrowserWindow, shell } from "electron";
import { ChildProcess, spawn } from "node:child_process";
import path from "node:path";

const DEV = process.env.VITE_DEV === "1";
const DEV_URL = process.env.VITE_DEV_URL ?? "http://localhost:5173";
const API_PORT = process.env.AUDIONET_API_PORT ?? "8710";

let backend: ChildProcess | null = null;

function spawnBackend(): void {
  if (process.env.AUDIONET_SPAWN_BACKEND !== "1") return;
  const python = process.env.AUDIONET_PYTHON ?? "python3";
  const backendDir =
    process.env.AUDIONET_BACKEND_DIR ?? path.resolve(__dirname, "..", "..", "backend");

  backend = spawn(python, ["-m", "audionet.main", "--port", API_PORT], {
    cwd: backendDir,
    env: { ...process.env, PYTHONPATH: backendDir },
    stdio: "inherit",
  });
  backend.on("exit", (code) => {
    console.log(`[audionet] backend exited with code ${code}`);
    backend = null;
  });
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: "#0E1420",
    title: "AudioNet",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // External links open in the system browser, never inside the app shell.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (DEV) {
    void win.loadURL(DEV_URL);
    win.webContents.openDevTools({ mode: "detach" });
  } else {
    void win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

app.whenReady().then(() => {
  spawnBackend();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  backend?.kill("SIGTERM");
});
