import { copyFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const source = path.resolve('node_modules/stockfish/bin')
const target = path.resolve('public/stockfish')
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']
await mkdir(target, { recursive: true })
for (const file of files) {
  const from = path.join(source, file)
  if (!existsSync(from)) {
    throw new Error(`Stockfish asset missing: ${from}. Check the installed stockfish package version.`)
  }
  await copyFile(from, path.join(target, file))
}
console.log('ChessUp: copied the Stockfish browser engine into public/stockfish.')
