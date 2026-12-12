import { Chess, type Square } from 'chess.js'

type Props = {
  game: Chess
  selected: Square | null
  legalTargets: Square[]
  lastMove: { from: Square; to: Square } | null
  flipped: boolean
  onSquare: (square: Square) => void
}
const files = ['a','b','c','d','e','f','g','h']
const glyph: Record<string, string> = {
  wk:'♔', wq:'♕', wr:'♖', wb:'♗', wn:'♘', wp:'♙',
  bk:'♚', bq:'♛', br:'♜', bb:'♝', bn:'♞', bp:'♟',
}
export default function ChessBoard({ game, selected, legalTargets, lastMove, flipped, onSquare }: Props) {
  const ranks = flipped ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1]
  const cols = flipped ? [...files].reverse() : files
  return <div className="board" role="grid" aria-label="Chess board">
    {ranks.flatMap((rank) => cols.map((file) => {
      const square = `${file}${rank}` as Square
      const piece = game.get(square)
      const dark = (files.indexOf(file) + rank) % 2 === 0
      const isSelected = selected === square
      const target = legalTargets.includes(square)
      const last = lastMove?.from === square || lastMove?.to === square
      return <button
        type="button" role="gridcell" key={square}
        aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
        className={`square ${dark ? 'dark' : 'light'} ${isSelected ? 'selected' : ''} ${last ? 'last-move' : ''}`}
        onClick={() => onSquare(square)}
      >
        {piece && <span className={`piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`}>{glyph[piece.color + piece.type]}</span>}
        {target && <span className={piece ? 'capture-dot' : 'move-dot'} />}
        {file === (flipped ? 'h' : 'a') && <span className="coord rank">{rank}</span>}
        {rank === (flipped ? 1 : 8) && <span className="coord file">{file}</span>}
      </button>
    }))}
  </div>
}