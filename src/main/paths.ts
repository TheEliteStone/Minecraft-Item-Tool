import { homedir } from 'os'
import { join } from 'path'

export const CURSEFORGE_INSTANCES = join(homedir(), 'curseforge', 'minecraft', 'Instances')
export const PRISM_INSTANCES = join(homedir(), 'AppData', 'Roaming', 'PrismLauncher', 'instances')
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
