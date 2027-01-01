#!/usr/bin/env node
/**
 * Собирает тексты вопросов из src/content в scripts/question_lines.json —
 * чтобы workflow генерации озвучки мог прочитать их голосом ведущего.
 *
 * Запуск: npm run questions
 */
import { build } from 'vite'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const outDir = join(root, 'dist-dump')

await build({
  root,
  logLevel: 'error',
  build: {
    ssr: 'src/dumpContent.ts',
    outDir,
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: 'dump.mjs' } },
  },
})

const json = execFileSync(process.execPath, [join(outDir, 'dump.mjs')], { encoding: 'utf8' })
const parsed = JSON.parse(json)
const target = join(here, 'question_lines.json')
writeFileSync(target, JSON.stringify(parsed, null, 1) + '\n', 'utf8')
rmSync(outDir, { recursive: true, force: true })
console.log(`записано ${Object.keys(parsed).length} вопросов → scripts/question_lines.json`)
