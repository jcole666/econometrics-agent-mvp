import { contextBridge, ipcRenderer } from "electron";

function readLocalToken(): string {
  try {
    return (ipcRenderer.sendSync("get-local-token") as string) || "";
  } catch {
    return "";
  }
}

contextBridge.exposeInMainWorld("workbench", {
  platform: process.platform,
  localToken: readLocalToken(),
  onOpenModelSettings: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on("open-model-settings", listener);
    return () => ipcRenderer.removeListener("open-model-settings", listener);
  },
  onDataFileSelected: (callback: (payload: { name: string; data: ArrayBuffer }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { name: string; data: ArrayBuffer }) => callback(payload);
    ipcRenderer.on("data-file-selected", listener);
    return () => ipcRenderer.removeListener("data-file-selected", listener);
  },
  onSidecarStatus: (callback: (payload: { ready: boolean; message: string }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { ready: boolean; message: string }) => callback(payload);
    ipcRenderer.on("sidecar-status", listener);
    return () => ipcRenderer.removeListener("sidecar-status", listener);
  },
  saveTextFile: (payload: { fileName: string; content: string }) => {
    return ipcRenderer.invoke("save-text-file", payload);
  },
  saveReportPdf: (payload: { fileName: string; title: string; markdown: string }) => {
    return ipcRenderer.invoke("save-report-pdf", payload);
  },
  saveBinaryFile: (payload: { fileName: string; base64: string; title?: string }) => {
    return ipcRenderer.invoke("save-binary-file", payload);
  },
  saveImageFile: (payload: { fileName: string; dataUrl: string }) => {
    return ipcRenderer.invoke("save-image-file", payload);
  }
});
