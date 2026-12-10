import { characters } from './characters'
export const cinematicThemes = characters.map((c) => ({
  day: c.day,
  name: c.name,
  color: c.primary,
  shade: c.secondary,
  atmosphere: c.particle,
  float:
    c.particle === 'earth' ? 3 : c.particle === 'clouds' ? 13 : 7 + (c.day % 4),
  duration: 3.8 + (c.day % 5) * 0.4,
  entrance: ['clouds', 'feathers', 'wind'].includes(c.particle)
    ? 'cloud'
    : c.particle === 'snow'
      ? 'snow'
      : 'light',
  roomBackground: ['sparks', 'light', 'sand', 'bells'].includes(c.particle)
    ? '#3c241f'
    : ['leaves', 'flowers', 'earth'].includes(c.particle)
      ? '#183b31'
      : '#152c45',
}))
