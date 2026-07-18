/**
 * Preload — minimal, locked-down bridge.
 *
 * The renderer talks to the AudioNet backend directly over HTTP/WS on
 * localhost, so no privileged IPC surface is needed. We expose only a tiny
 * read-only descriptor for diagnostics.
 */
import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("audionetShell", {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});
