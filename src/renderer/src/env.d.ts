import type { Api, OverlayApi } from '../../shared/types'
declare global {
  interface Window { dumi: Api; overlay: OverlayApi }
}
