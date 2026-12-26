// Сжимает модели в готовой сборке: dist/models/*.glb. Исходники в public/models не трогает.
// Точки остаются дробными (-vpf), поэтому у узлов не появляется своих сдвигов и масштаба: сцена ставит их сама.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, renameSync, statSync } from 'node:fs'

const dir = 'dist/models'
if (!existsSync(dir)) { console.error('Сначала собери игру: vite build'); process.exit(1) }
let before = 0, after = 0
for (const name of readdirSync(dir).filter((f) => f.endsWith('.glb'))) {
  const from = `${dir}/${name}`, to = `${dir}/packed-${name}`
  before += statSync(from).size
  execFileSync('node_modules/.bin/gltfpack', ['-i', from, '-o', to, '-cc', '-kn', '-km', '-vpf'], { stdio: ['ignore', 'ignore', 'inherit'] })
  renameSync(to, from)
  after += statSync(from).size
}
const mb = (n: number) => (n / 1048576).toFixed(1).replace('.', ',')
console.log(`Модели: ${mb(before)} → ${mb(after)} МБ`)
