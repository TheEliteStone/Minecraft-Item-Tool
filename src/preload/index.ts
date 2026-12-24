import { contextBridge, ipcRenderer } from 'electron'
import type { AppSettings } from '../shared/settings'
import type { IndexProgress, LookupMode, PackJeiApi } from '../shared/types'

const api: PackJeiApi = {
  listInstances: () => ipcRenderer.invoke('listInstances'),
  openInstance: (instanceId, force) => ipcRenderer.invoke('openInstance', instanceId, force),
  getStatus: () => ipcRenderer.invoke('getStatus'),
  searchItems: (query, page, pageSize) => ipcRenderer.invoke('searchItems', query, page, pageSize),
  getItem: (id) => ipcRenderer.invoke('getItem', id),
  getRecipes: (itemId, mode: LookupMode, category, page) =>
    ipcRenderer.invoke('getRecipes', itemId, mode, category, page),
  getIcon: (id) => ipcRenderer.invoke('getIcon', id),
  startCapture: () => ipcRenderer.invoke('startCapture'),
  getCaptureStatus: () => ipcRenderer.invoke('getCaptureStatus'),
  onProgress: (handler) => {
    const listener = (_event: unknown, progress: IndexProgress): void => handler(progress)
    ipcRenderer.on('progress', listener)
    return () => ipcRenderer.removeListener('progress', listener)
  },
  getSettings: () => ipcRenderer.invoke('getSettings'),
  saveSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('saveSettings', patch),
  resetLayout: () => ipcRenderer.invoke('resetLayout'),
  pickDirectory: (defaultPath) => ipcRenderer.invoke('pickDirectory', defaultPath)
}

contextBridge.exposeInMainWorld('packjei', api)
