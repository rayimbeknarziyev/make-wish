import { Link } from 'react-router-dom'
import { Gift, Heart, ShoppingBag } from 'lucide-react'
import CandyIcon from './CandyIcon'
import CandyBalanceCounter from './CandyBalanceCounter'
import type { ShopState } from '../../types/economy'
import AudioPreferences from './AudioPreferences'
export default function ChildEconomyNav({
  state,
  parent = false,
}: {
  state: ShopState
  parent?: boolean
}) {
  const query = parent ? `?child=${state.child.id}` : ''
  return (
    <nav className="child-magic-nav" aria-label="Твоё волшебство">
      <Link to={`/wallet${query}`}>
        <CandyIcon size={25} />
        <span>Мои конфетки</span>
        <CandyBalanceCounter balance={state.wallet.balance} />
      </Link>
      <Link to={`/shop${query}`}>
        <ShoppingBag />
        <span>Лавка Деда Мороза</span>
      </Link>
      <Link to={`/my-gifts${query}`}>
        <Gift />
        <span>Мои подарки</span>
      </Link>
      <Link to={`/shop${query}${query ? '&' : '?'}dream=1`}>
        <Heart />
        <span>Моя мечта</span>
      </Link>
      <AudioPreferences />
    </nav>
  )
}
