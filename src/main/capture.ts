import { copyFileSync, existsSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { spawn } from 'child_process'
import type { CaptureStatus, PackInstance } from '../shared/types'
import { CURSEFORGE_EXE, PRISM_EXE } from './paths'
import { findDumpPath, writeDumpFlag } from './dump'

let status: CaptureStatus = { running: false, message: '', dumpPath: null }

export function getCaptureStatus(): CaptureStatus {
  return status
}

export function exporterJarName(instance: PackInstance): string | null {
  if (instance.minecraftVersion === '1.21.1' && instance.loader === 'neoforge') {
    return 'packjei-export-1.21.1-neoforge.jar'
  }
  if (instance.minecraftVersion === '1.20.1' && instance.loader === 'forge') {
    return 'packjei-export-1.20.1-forge.jar'
  }
  if (instance.minecraftVersion === '26.1.2' && instance.loader === 'neoforge') {
    return 'packjei-export-26.1.2-neoforge.jar'
  }
  if (instance.minecraftVersion === '1.7.10' && instance.loader === 'forge') {
    return 'packjei-export-1.7.10-forge.jar'
  }
  return null
}

export async function startCapture(instance: PackInstance, exporterRoot: string): Promise<CaptureStatus> {
  const jarName = exporterJarName(instance)
  if (!jarName) {
    status = { running: false, message: `No exporter for ${instance.minecraftVersion} ${instance.loader}`, dumpPath: null }
    return status
  }
  const jarPath = join(exporterRoot, jarName)
  if (!existsSync(jarPath)) {
    status = { running: false, message: `Exporter jar missing: ${jarName}`, dumpPath: null }
    return status
  }
  const modsDir = join(instance.gamePath, 'mods')
  copyFileSync(jarPath, join(modsDir, jarName))
  writeDumpFlag(instance.gamePath)
  status = {
    running: true,
    message: 'Exporter installed. Launch the pack and join a world to dump JEI/NEI data.',
    dumpPath: join(instance.gamePath, 'packjei-dump')
  }
  launchInstance(instance)
  return status
}

export function refreshCapture(instance: PackInstance): CaptureStatus {
  const dumpPath = findDumpPath(instance.gamePath)
  if (dumpPath) {
    status = { running: false, message: 'Live dump found', dumpPath }
  }
  return status
}

function firstWorld(gamePath: string): string | null {
  const saves = join(gamePath, 'saves')
  if (!existsSync(saves)) return null
  const worlds = readdirSync(saves).filter((name) => {
    try {
      return statSync(join(saves, name)).isDirectory()
    } catch {
      return false
    }
  })
  return worlds[0] ?? null
}

function launchInstance(instance: PackInstance): void {
  if (instance.launcher === 'prism' && existsSync(PRISM_EXE)) {
    const world = firstWorld(instance.gamePath)
    const args = world ? ['--launch', instance.name, '--world', world] : ['--launch', instance.name]
    spawn(PRISM_EXE, args, { detached: true, stdio: 'ignore' }).unref()
    status.message = world
      ? `Launched Prism instance ${instance.name} into ${world}. The dump starts after JEI/NEI loads.`
      : `Launched Prism instance ${instance.name}. Join a world to finish the dump.`
    return
  }
  if (instance.launcher === 'curseforge' && existsSync(CURSEFORGE_EXE)) {
    spawn(CURSEFORGE_EXE, [], { detached: true, stdio: 'ignore' }).unref()
    status.message = `Opened CurseForge. Launch ${instance.name} and join a world to finish the dump.`
  }
}

export function exporterSearchRoots(appPath: string): string[] {
  return [join(appPath, 'exporters', 'dist'), join(appPath, '..', 'exporters', 'dist'), join(process.cwd(), 'exporters', 'dist')]
}

export function findExporterRoot(appPath: string): string {
  for (const root of exporterSearchRoots(appPath)) {
    if (existsSync(root) && readdirSync(root).some((name) => name.endsWith('.jar'))) return root
  }
  return join(process.cwd(), 'exporters', 'dist')
}
