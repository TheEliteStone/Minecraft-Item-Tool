import { app, BrowserWindow, ipcMain } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'

app.setPath('userData', join(app.getPath('appData'), 'packjei'))

function appIconPath(): string | undefined {
  const candidates = [
    join(__dirname, '../../resources/packjei.ico'),
    join(process.resourcesPath, 'packjei.ico')
  ]
  return candidates.find((path) => existsSync(path))
}
import {
  captureCurrent,
  currentStatus,
  getIcon,
  getItem,
  getRecipes,
  listInstances,
  openInstance,
  pollCapture,
  search
} from './session'

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0b1017',
    autoHideMenuBar: true,
    title: 'Pack Item Viewer',
    icon: appIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

app.setName('Pack Item Viewer')

app.whenReady().then(async () => {
  if (process.env.PACKJEI_INDEX) {
    const { openInstance, listInstances: list } = await import('./session')
    const instances = list()
    const target = instances.find((instance) => instance.id === process.env.PACKJEI_INDEX) ?? instances[0]
    try {
      const status = await openInstance(target.id, true, (progress) => {
        console.log(`${progress.phase} ${progress.current}/${progress.total} ${progress.message}`)
      })
      console.log(JSON.stringify(status, null, 2))
    } catch (error) {
      console.error(error)
      app.exit(1)
      return
    }
    app.quit()
    return
  }

  ipcMain.handle('listInstances', () => listInstances())
  ipcMain.handle('openInstance', async (event, instanceId: string, force?: boolean) => {
    return openInstance(instanceId, Boolean(force), (progress) => {
      event.sender.send('progress', progress)
    })
  })
  ipcMain.handle('getStatus', () => currentStatus())
  ipcMain.handle('searchItems', (_event, query: string, page: number, pageSize: number) => search(query, page, pageSize))
  ipcMain.handle('getItem', (_event, id: string) => getItem(id))
  ipcMain.handle(
    'getRecipes',
    (_event, itemId: string, mode: 'recipes' | 'uses', category: string | null, page: number) =>
      getRecipes(itemId, mode, category, page)
  )
  ipcMain.handle('getIcon', (_event, id: string) => getIcon(id))
  ipcMain.handle('startCapture', () => captureCurrent())
  ipcMain.handle('getCaptureStatus', () => pollCapture())

  if (process.env.PACKJEI_OPEN) {
    await openInstance(process.env.PACKJEI_OPEN, false, () => undefined)
  }

  const win = createWindow()
  if (process.env.PACKJEI_SCREENSHOT) {
    win.webContents.once('did-finish-load', async () => {
      try {
        win.show()
        const selector = process.env.PACKJEI_OPEN ? '.app-shell' : '.picker'
        for (let i = 0; i < 40; i++) {
          const ready = await win.webContents.executeJavaScript(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
          if (ready) break
          await new Promise((resolve) => setTimeout(resolve, 500))
        }
        if (process.env.PACKJEI_OPEN) {
          for (let i = 0; i < 80; i++) {
            const icons = await win.webContents.executeJavaScript(`document.querySelectorAll('.item-grid .slot img').length`)
            if (icons > 60) break
            await new Promise((resolve) => setTimeout(resolve, 400))
          }
          await new Promise((resolve) => setTimeout(resolve, 3500))
        } else {
          await new Promise((resolve) => setTimeout(resolve, 800))
        }
        if (process.env.PACKJEI_QUERY) {
          await win.webContents.executeJavaScript(`
            const input = document.getElementById('item-search');
            if (input) {
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              setter.call(input, ${JSON.stringify(process.env.PACKJEI_QUERY)});
              input.dispatchEvent(new Event('input', { bubbles: true }));
            }
          `)
          await new Promise((resolve) => setTimeout(resolve, 2500))
        }
        if (process.env.PACKJEI_LOOKUP) {
          await win.webContents.executeJavaScript(
            `document.querySelector('.item-grid .slot')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`
          )
          await new Promise((resolve) => setTimeout(resolve, 2500))
        }
        if (process.env.PACKJEI_CATEGORY) {
          await win.webContents.executeJavaScript(`
            const buttons = [...document.querySelectorAll('.tabs button')];
            const match = buttons.find((button) => button.textContent?.toLowerCase().includes(${JSON.stringify(process.env.PACKJEI_CATEGORY.toLowerCase())}));
            match?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          `)
          await new Promise((resolve) => setTimeout(resolve, 1500))
        }
        let image = null
        for (let i = 0; i < 5; i++) {
          try {
            image = await win.webContents.capturePage()
            break
          } catch {
            await new Promise((resolve) => setTimeout(resolve, 400))
          }
        }
        if (!image) throw new Error('Screenshot capture failed')
        const { writeFileSync } = await import('fs')
        writeFileSync(process.env.PACKJEI_SCREENSHOT!, image.toPNG())
      } catch (error) {
        console.error(error)
      }
      app.quit()
    })
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
