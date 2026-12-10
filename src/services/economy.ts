import { supabase } from '../lib/supabase'
export function economyError(error: unknown) {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String(error.message)
      : ''
  const explanations: Record<string, string> = {
    GIFT_AVAILABILITY_ENDED:
      'Срок уже прошёл. Измените даты или сохраните подарок как черновик.',
    GIFT_IMAGE_NOT_UPLOADED:
      'Изображение ещё не загружено. Выберите файл и дождитесь загрузки.',
    GIFT_UNATTAINABLE:
      'Эта цена пока недостижима. Уменьшите её или сохраните подарок как черновик.',
    PARENT_COMMITMENT_REQUIRED:
      'Перед публикацией подтвердите, что готовы предоставить этот подарок.',
    REWARD_ALREADY_SPENT_CANCEL_GIFT_FIRST:
      'Эти конфетки уже использованы. Сначала отмените и верните стоимость неподаренного подарка.',
    RESET_HAS_GIFTS_CANCEL_UNDELIVERED_FIRST:
      'Прогресс связан с выбранными подарками. Сначала отмените неподаренные заказы. Историю подаренных подарков нельзя сбросить.',
    DELIVERED_GIFT_CANNOT_BE_CANCELLED: 'Подаренный подарок нельзя отменить.',
    INSUFFICIENT_CANDIES:
      'Пока не хватает конфеток. Можно продолжить приключение или выбрать другую мечту.',
    OUT_OF_STOCK: 'Этот подарок уже закончился. Можно выбрать другой.',
    GIFT_ALREADY_SELECTED:
      'Этот подарок уже выбран. Он ждёт тебя в разделе «Мои подарки».',
    GIFT_UNAVAILABLE:
      'Сейчас этот подарок недоступен. Посмотрим, что ещё есть в лавке?',
    CHILD_SESSION_REQUIRED:
      'Это действие доступно только на подключённом устройстве ребёнка.',
    SESSION_REVOKED:
      'Устройство отключено. Попросите родителя подключить его заново.',
  }
  return (
    Object.entries(explanations).find(([code]) =>
      message.includes(code),
    )?.[1] ??
    'Не удалось сохранить изменения. Проверьте данные и подключение, затем попробуйте снова.'
  )
}
export async function uploadGiftImage(
  file: File,
  parentId: string,
  childId: string,
) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5242880
  )
    throw new Error('Допустимы JPG, PNG и WebP до 5 МБ.')
  const bitmap = await createImageBitmap(file)
  const ratio = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * ratio)
  canvas.height = Math.round(bitmap.height * ratio)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('IMAGE_CONVERSION_FAILED'))),
      'image/webp',
      0.86,
    ),
  )
  const path = `${parentId}/${childId}/${crypto.randomUUID()}.webp`
  const { error } = await supabase.storage
    .from('gift-images')
    .upload(path, blob, { contentType: 'image/webp', upsert: false })
  if (error) throw error
  return path
}
