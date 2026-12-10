export interface PanoramaRoom {
  id: string
  characterId: number
  roomNumber: number
  title: string
  originalImage: string
  projection: 'equirectangular'
  panorama: string | null
  status: 'awaiting-artwork' | 'ready-for-review' | 'reviewed' | 'rejected'
  variants: {
    width: number
    height: number
    path: string
    bytes: number
    sha256: string
  }[]
  initial: { yaw: number; pitch: number; zoom: number }
  character: {
    yaw: number
    pitch: number
    distance: number
    width: number
    height: number
  }
  environment: {
    id: string
    kind: string
    yaw: number
    pitch: number
    width: number
    height: number
  }[]
  hotspots: {
    id: string
    label: string
    kind: string
    yaw: number
    pitch: number
  }[]
  provenance: string
}
