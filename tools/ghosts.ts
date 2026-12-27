// Силуэты рисунков: крошечные маски, которые стоят на их месте, пока сами рисунки едут по сети. Пишет src/ui/ghosts.ts.
//   npm run ghosts        запускать, когда в public/ui поменялся лист
import { readFileSync, writeFileSync } from 'node:fs'
import { open } from './browser.ts'

/** Лист и сколько рисунков в его ряду. */
const SHEETS: Record<string, number> = { masters: 3, 'amulets-1': 4, 'amulets-2': 4, 'amulets-3': 4, guilds: 4, houses: 4, roads: 3, trials: 4, 'trials-2': 2, props: 4, path: 4, resources: 4 }
/** Точек на один рисунок. Растянутые в двадцать раз, они дают мягкое пятно в форме рисунка. */
const CELL = 18

/** Браузер вкладывает в картинку цветовой профиль на полкилобайта: маске он ни к чему. */
function bare(webp: Buffer): Buffer {
  const parts: Buffer[] = []
  for (let at = 12; at < webp.length;) {
    const long = webp.readUInt32LE(at + 4), part = Buffer.from(webp.subarray(at, at + 8 + long + (long % 2))), kind = part.toString('latin1', 0, 4)
    at += part.length
    if (kind === 'VP8X') part[8]! &= ~0x20
    if (kind !== 'ICCP') parts.push(part)
  }
  const head = Buffer.from(webp.subarray(0, 12)), body = Buffer.concat(parts)
  head.writeUInt32LE(body.length + 4, 4)
  return Buffer.concat([head, body])
}

const s = await open({ url: 'about:blank' })
const lines: string[] = []
let size = 0
for (const [name, cols] of Object.entries(SHEETS)) {
  const src = `data:image/webp;base64,${readFileSync(`public/ui/${name}.webp`).toString('base64')}`
  const mask = await s.page.evaluate(async ([src, width]) => {
    const image = new Image()
    image.src = src as string
    await image.decode()
    const w = width as number, height = Math.round((image.height * w) / image.width), canvas = Object.assign(document.createElement('canvas'), { width: w, height }), c = canvas.getContext('2d')!
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, 0, 0, w, height)
    const pic = c.getImageData(0, 0, w, height), d = pic.data
    // Светлое в рисунке остаётся светлым и в силуэте: видно не только край, но и где лицо, а где руки. Шестнадцати ступеней хватает.
    for (let i = 0; i < d.length; i += 4) { const light = (d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11) / 255; d[i + 3] = Math.round((d[i + 3]! * (0.5 + 0.5 * light)) / 17) * 17; d[i] = d[i + 1] = d[i + 2] = 0 }
    c.putImageData(pic, 0, 0)
    return canvas.toDataURL('image/webp', 0.1).split(',')[1]!
  }, [src, CELL * cols] as const), small = bare(Buffer.from(mask, 'base64')).toString('base64')
  size += small.length
  lines.push(`  '${name}': '${small}',`)
}
await s.finish()
writeFileSync('src/ui/ghosts.ts', `/** Силуэты рисунков, пока те едут по сети: картинки webp в base64. Файл пишет \`npm run ghosts\`, руками его не правят. */\nexport const GHOSTS: Readonly<Record<string, string>> = {\n${lines.join('\n')}\n}\n`)
console.log(`Силуэтов ${lines.length}, вместе ${(size / 1024).toFixed(1)} КБ`)
