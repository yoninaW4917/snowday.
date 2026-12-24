import { camera35mm } from '../WinterEnvironment/stage'

/** Print the current view as a deckle-edged postcard and download it. */
export async function savePostcard() {
  const photo = camera35mm.snap?.()
  if (!photo) return false
  await document.fonts.ready
  const W = 1500
  const H = 1800
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  c.fillStyle = '#f4f7ff'
  c.fillRect(0, 0, W, H)
  const m = 70
  const iw = W - m * 2
  const ih = 1410
  // Crop to the middle of the frame, biased up so the hat always fits.
  const k = Math.max(iw / photo.width, ih / photo.height)
  const sw = iw / k
  const sh = ih / k
  c.save()
  c.beginPath()
  c.roundRect(m, m, iw, ih, 26)
  c.clip()
  c.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) * 0.32, sw, sh, m, m, iw, ih)
  c.restore()
  c.fillStyle = '#23407c'
  c.font = '800 104px Sniglet'
  c.textBaseline = 'alphabetic'
  c.fillText('SNOWDAY', m, 1622)
  c.font = 'italic 500 50px "Ibarra Real Nova"'
  c.fillStyle = '#4b659c'
  c.fillText('A little winter, whenever you need it.', m + 4, 1706)
  c.textAlign = 'right'
  c.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), W - m, 1610)
  const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'))
  if (!blob) return false
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'snowday-snowman.png'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return true
}
