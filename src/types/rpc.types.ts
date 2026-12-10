// Schema contract authored from migrations. Regenerate against the linked project before release.
import type { AdventureState, Child, Device } from './domain'
import type { StoryState, StoryKind } from '../features/story/story'
import type {
  ShopState,
  GiftDraft,
  RewardSettings,
  RewardOverride,
  RedemptionResult,
} from './economy'
type Fn<A, R> = { Args: A; Returns: R }
export interface RpcContract {
  public: {
    Tables: Record<string, never>
    Views: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
    Functions: {
      story_state: Fn<{ p_child: string }, StoryState>
      mark_story_seen: Fn<{ p_child: string; p_kind: StoryKind }, undefined>
      shop_state: Fn<{ p_child?: string }, ShopState>
      save_gift: Fn<
        { p_child: string; p_data: GiftDraft; p_gift?: string },
        string
      >
      save_reward_settings: Fn<
        {
          p_child: string
          p_settings: RewardSettings & { overrides: RewardOverride[] }
        },
        undefined
      >
      redeem_gift: Fn<
        {
          p_child: string
          p_gift: string
          p_expected_price: number
          p_request: string
        },
        RedemptionResult
      >
      favorite_gift: Fn<{ p_child: string; p_gift?: string }, undefined>
      cancel_gift_redemption: Fn<{ p_redemption: string }, undefined>
      set_gift_fulfillment: Fn<
        { p_redemption: string; p_status: string; p_notes: string },
        undefined
      >
      read_parent_notifications: Fn<{ p_child: string }, undefined>
      is_parent: Fn<Record<string, never>, boolean>
      list_children: Fn<Record<string, never>, Child[]>
      create_child: Fn<
        { p_name: string; p_start: string; p_timezone: string },
        string
      >
      update_child: Fn<
        {
          p_child: string
          p_name: string
          p_start: string
          p_timezone: string
        },
        undefined
      >
      adventure_state: Fn<{ p_child?: string }, AdventureState>
      generate_pairing_code: Fn<{ p_child: string }, string>
      redeem_pairing_code: Fn<{ p_code: string }, string | null>
      list_devices: Fn<{ p_child: string }, Device[]>
      revoke_device: Fn<{ p_device: string }, undefined>
      submit_mission: Fn<{ p_child: string; p_day: number }, undefined>
      approve_mission: Fn<{ p_child: string; p_day: number }, undefined>
      reverse_approval: Fn<{ p_child: string; p_day: number }, undefined>
      unlock_day: Fn<{ p_child: string; p_day: number }, undefined>
      reset_progress: Fn<{ p_child: string }, undefined>
      edit_mission: Fn<
        {
          p_child: string
          p_day: number
          p_mission: string
          p_dialogue: string
          p_thanks: string
          p_titles: string[]
          p_messages: string[]
        },
        undefined
      >
      save_settings: Fn<
        {
          p_child: string
          p_music: boolean
          p_sound: boolean
          p_animations: boolean
          p_voice: boolean
        },
        undefined
      >
    }
  }
}
