import { homedir } from 'os'
import { join } from 'path'
import { loadSettings } from './settings'

export function defaultCurseforgeInstances(): string {
  return join(homedir(), 'curseforge', 'minecraft', 'Instances')
}

export function defaultPrismInstances(): string {
  return join(homedir(), 'AppData', 'Roaming', 'PrismLauncher', 'instances')
}

export function curseforgeInstancesDir(): string {
  return loadSettings().curseforgeInstances || defaultCurseforgeInstances()
}

export function prismInstancesDir(): string {
  return loadSettings().prismInstances || defaultPrismInstances()
}

export const PRISM_CLIENT_LIBS = join(
  homedir(),
  'AppData',
  'Roaming',
  'PrismLauncher',
  'libraries',
  'com',
  'mojang',
  'minecraft'
)
export const CURSEFORGE_VERSIONS = join(homedir(), 'curseforge', 'minecraft', 'Install', 'versions')
export const PRISM_EXE = join(homedir(), 'AppData', 'Local', 'Programs', 'PrismLauncher', 'prismlauncher.exe')
export const CURSEFORGE_EXE = join(
  homedir(),
  'AppData',
  'Local',
  'Programs',
  'CurseForge Windows',
  'CurseForge.exe'
)

export function vanillaClientJar(version: string): string[] {
  return [
    join(PRISM_CLIENT_LIBS, version, `minecraft-${version}-client.jar`),
    join(CURSEFORGE_VERSIONS, version, `${version}.jar`)
  ]
}
