import EnhancedImage from '../../components/EnhancedImage'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { Redemption } from '../../types/economy'
import CharacterSprite from '../../components/cinematic/CharacterSprite'
import RoomEnvironment from '../../components/cinematic/RoomEnvironment'
import GiftImage from '../../components/economy/GiftImage'
import Dialogue from '../adventure/Dialogue'
import { useVisualQuality } from '../../hooks/useVisualQuality'
import { playMagicSound } from '../../lib/audio'
export default function SantaEntrance({
  redemption,
  childName,
  close,
}: {
  redemption: Redemption
  childName: string
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null),
    quality = useVisualQuality(),
    [stage, setStage] = useState(0)
  useEffect(() => {
    ref.current?.showModal()
    if (quality.reduced) {
      setStage(3)
      return
    }
    const timers = [800, 2300, 5200].map((delay, i) =>
      setTimeout(() => {
        setStage(i + 1)
        if (i === 1) playMagicSound('santa')
      }, delay),
    )
    return () => timers.forEach(clearTimeout)
  }, [quality.reduced])
  const text = `Хо-хо-хо! Какой замечательный подарок ты выбрал, ${childName}! ${redemption.parent_committed ? `Я бережно сохраню его в волшебной мастерской к событию «${redemption.delivery_occasion}».` : 'Твой выбор сохранён. Взрослые помогут подготовить семейное чудо.'}`
  return (
    <dialog
      ref={ref}
      className={`santa-cinematic santa-stage-${stage}`}
      onCancel={close}
      aria-label="Дед Мороз принимает твой подарок"
    >
      <div className="santa-workshop-scene">
        <EnhancedImage
          src="/assets/rooms/31/room-1.webp"
          alt="Новогодняя гостиная Деда Мороза"
        />
        <RoomEnvironment
          day={31}
          room={1}
          restored
          environment={{
            kind: 'snow',
            glows: [{ x: 50, y: 35, size: 40 }],
            fireplace: { x: 76, y: 50, width: 14, height: 20 },
          }}
        />
      </div>
      <div className="santa-doorway" />
      <motion.div
        className="santa-visitor"
        initial={quality.reduced ? false : { opacity: 0, y: 80, scale: 0.75 }}
        animate={{ opacity: stage >= 1 ? 1 : 0, y: 0, scale: 1 }}
        transition={{ duration: 1.5 }}
      >
        <CharacterSprite day={31} mood={stage >= 2 ? 'speaking' : 'entering'} />
        <span className="santa-staff-light" />
      </motion.div>
      <motion.div
        className="santa-selected-present"
        initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
        animate={
          stage >= 3
            ? { x: 140, y: 130, scale: 0.12, opacity: 0 }
            : { y: [0, -15, 0], rotate: [-3, 3, -3] }
        }
        transition={
          stage >= 3 ? { duration: 1.5 } : { duration: 2, repeat: Infinity }
        }
      >
        <GiftImage
          path={redemption.gift_image_snapshot}
          alt={redemption.gift_name_snapshot}
        />
        <strong>{redemption.gift_name_snapshot}</strong>
      </motion.div>
      <div className="santa-dialogue">
        <span className="eyebrow">
          ВЫБОР СОХРАНЁН · КОНФЕТКИ УЧТЕНЫ ОДИН РАЗ
        </span>
        {stage >= 2 && <Dialogue text={text} animated={quality.animate} />}
        <button className="gold-btn" onClick={close}>
          {stage >= 3 ? 'К моим подаркам' : 'Пропустить анимацию'}
        </button>
      </div>
      <div className="santa-snow-veil" />
      <button className="scene-back santa-close" onClick={close}>
        Закрыть сказку
      </button>
    </dialog>
  )
}
