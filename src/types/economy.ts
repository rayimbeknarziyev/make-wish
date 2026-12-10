import type { Child } from './domain'
export interface FutureReward {
  day: number
  amount: number
  available_on: string
}
export interface CandyPotential {
  balance: number
  earned: number
  spent: number
  completed: number
  reward_per_room: number
  daily_reward: number
  future: FutureReward[]
}
export interface RewardSettings {
  child_id?: string
  reward_per_room: number
  shop_enabled: boolean
  shop_available_from: string | null
  delivery_occasion: string
  holiday_date: string
  candy_sound: boolean
  celebrations: boolean
}
export interface RewardOverride {
  day: number
  reward_per_room: number
}
export interface Gift {
  id: string
  parent_id: string
  child_id: string
  name: string
  description: string
  image_path: string | null
  candy_price: number
  available_quantity: number | null
  allow_multiple_redemptions: boolean
  status: 'draft' | 'active' | 'hidden' | 'archived'
  available_from: string | null
  available_until: string | null
  delivery_occasion: string
  parent_committed: boolean
  created_at: string
}
export type GiftDraft = Omit<
  Gift,
  'id' | 'parent_id' | 'child_id' | 'created_at'
>
export interface Redemption {
  id: string
  child_id: string
  gift_id: string | null
  candy_price_paid: number
  gift_name_snapshot: string
  gift_description_snapshot: string
  gift_image_snapshot: string | null
  public_status: 'selected' | 'workshop' | 'received' | 'cancelled'
  redeemed_at: string
  cancelled_at: string | null
  delivery_occasion: string
  holiday_date: string
  parent_committed: boolean
  redemption_request_id: string
}
export interface CandyTransaction {
  id: string
  child_id: string
  transaction_type:
    | 'mission_reward'
    | 'migration_reward'
    | 'gift_redemption'
    | 'gift_refund'
    | 'reward_reversal'
  signed_amount: number
  mission_progress_id: string | null
  completion_event_id: string | null
  reward_per_room: number | null
  gift_redemption_id: string | null
  description: string
  created_at: string
}
export interface Fulfillment {
  redemption_id: string
  parent_id: string
  private_status:
    'chosen' | 'purchased' | 'wrapped' | 'ready' | 'delivered' | 'cancelled'
  private_notes: string
  delivered_at: string | null
}
export interface ParentNotification {
  id: string
  notification_type: 'gift_selected' | 'budget_warning'
  gift_id: string
  related_redemption_id: string | null
  read_at: string | null
  created_at: string
}
export interface ShopState {
  child: Child
  server_now: string
  today: string
  settings: RewardSettings
  wallet: CandyPotential
  overrides: RewardOverride[]
  transactions: CandyTransaction[]
  gifts: Gift[]
  redemptions: Redemption[]
  favorite: string | null
  fulfillment: Fulfillment[]
  notifications: ParentNotification[]
}
export type RedemptionResult =
  | { code: 'OK'; redemption: Redemption; balance: number }
  | { code: 'PRICE_CHANGED'; price: number }
