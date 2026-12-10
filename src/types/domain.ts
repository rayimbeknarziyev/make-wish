export type MissionStatus = 'not_started' | 'pending' | 'completed'
export interface Character {
  day: number
  slug: string
  name: string
  description: string
  primary: string
  secondary: string
  particle: string
  portrait: string
}
export interface Child {
  id: string
  parent_id: string
  name: string
  adventure_start_date: string
  timezone: string
}
export interface Mission {
  day: number
  mission_text: string
  dialogue_text: string
  thank_you_text: string
  manual_unlock: boolean
  status: MissionStatus
  completion_event_id: string | null
  approved_at: string | null
  room_titles: string[]
  room_messages: string[]
}
export interface AdventureState {
  child: Child
  server_now: string
  current_day: number
  next_unlock_at: string | null
  completed: number
  missions: Mission[]
  unlocked_days: number[]
  settings: {
    music_enabled: boolean
    sound_effects_enabled: boolean
    animations_enabled: boolean
    voice_enabled: boolean
  }
}
export interface Device {
  id: string
  child_id: string
  created_at: string
  revoked_at: string | null
}
