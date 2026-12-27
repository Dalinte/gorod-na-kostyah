// Честная цена кадра готовой сборки: раздаёт dist из памяти и зовёт общий замер. Аргументы уходят ему как есть.
//   npm run build && /srv/projects/city-builder/tools/alone node tools/fps.ts --start 'Начать игру' --sizes 1920x1080
// alone занимает всю очередь трёх игр: не дольше минуты и не чаще раза в десять минут. Прикидка: heavy --quick node tools/fps.ts …
import { spawn } from 'node:child_process'
import { serve } from './browser.ts'

const { url, close } = await serve()
const run = spawn('node', ['/srv/projects/city-builder/tools/live/fps.ts', '--url', url, ...process.argv.slice(2)], { stdio: 'inherit' })
run.on('exit', async (code) => { await close(); process.exit(code ?? 1) })
