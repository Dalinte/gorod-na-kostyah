import type { Level, NumKey, NumTable } from '../core/types.ts'

/** Число предмета по уровню здания. */
export function numAt(table: NumTable | undefined, key: NumKey, level: Level = 1): number {
  const v = table?.[key] ?? 0
  return typeof v === 'number' ? v : v[level - 1]!
}
