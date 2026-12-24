import type { PackJeiApi } from '../shared/types'

declare global {
  interface Window {
    packjei: PackJeiApi
  }
}

export {}
