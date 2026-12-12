import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Chess, type Square, type PieceSymbol } from 'chess.js'
import { ArrowLeft, BookOpen, Bot, Globe2, LogOut, RotateCcw, UserRound, Swords, Crown, Sparkles } from 'lucide-react'
import ChessBoard from './components/ChessBoard'
import { hasSupabaseConfig, supabase } from './lib/supabase'
import { t, type Language, type TranslationKey } from './i18n'

type Mode = 'local' | 'ai'
type Review = { label: TranslationKey; explanation: string; best?: string; score?: number }
type EngineResult = { bestMove: string; scoreCp: number | null }
function useEngine() {
  const worker = useRef<Worker | null>(null)
  const listeners = useRef<((line: string) => void)[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    try {
      const w = new Worker('/stockfish/stockfish-19-lite-single.js')
      worker.current = w
      w.onmessage = (event: MessageEvent<string>) => {
        const line = String(event.data ?? '')
        if (line === 'uciok') { setReady(true); w.postMessage('isready') }
        listeners.current.forEach((fn) => fn(line))
      }
      w.onerror = () => setError(true)
      w.postMessage('uci')
      return () => { w.terminate(); worker.current = null }
    } catch { setError(true) }
  }, [])
  const command = useCallback(async (fen: string, depth: number): Promise<EngineResult> => {
    if (!ready || !worker.current) throw new Error('Engine is not ready')
    let scoreCp: number | null = null
    const result = new Promise<EngineResult>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        listeners.current = listeners.current.filter((fn) => fn !== handler)
        reject(new Error('Engine timeout'))
      }, 25000)
      const handler = (line: string) => {
        const score = line.match(/\bscore cp (-?\d+)/)
        if (score) scoreCp = Number(score[1])
        const best = line.match(/^bestmove\s+(\S+)/)
        if (best) {
          window.clearTimeout(timer)
          listeners.current = listeners.current.filter((fn) => fn !== handler)
          resolve({ bestMove: best[1], scoreCp })
        }
      }
      listeners.current.push(handler)
      worker.current!.postMessage(`position fen ${fen}`)
      worker.current!.postMessage(`go depth ${depth}`)
    })
    return result
  }, [ready])
  return { ready, error, command }
}

function App() {
  const [lang, setLang] = useState<Language>('en')
  const [page, setPage] = useState<'home'|'game'|'rules'|'account'>('home')
  const [mode, setMode] = useState<Mode>('local')
  const [difficulty, setDifficulty] = useState<'medium'|'hard'>('medium')
  const [game, setGame] = useState(() => new Chess())
  const [selected, setSelected] = useState<Square | null>(null)
  const [legalTargets, setLegalTargets] = useState<Square[]>([])
  const [lastMove, setLastMove] = useState<{from: Square; to: Square} | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [thinking, setThinking] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [authMode, setAuthMode] = useState<'login'|'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [user, setUser] = useState<any>(null)
  const [profileName, setProfileName] = useState('')
  const [notice, setNotice] = useState('')
  const history = useRef<string[]>([])
  const { ready: engineReady, error: engineError, command } = useEngine()
  const isArabic = lang === 'ar'
  const tr = (key: TranslationKey) => t(lang, key)
  const turnName = game.turn() === 'w' ? tr('white') : tr('black')
  const gameOver = game.isGameOver()
  const status = game.isCheckmate() ? tr('checkmate') : game.isStalemate() || game.isDraw() ? tr('draw') : game.isCheck() ? `${turnName}: check` : `${turnName} ${tr('turn')}`

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => listener.subscription.unsubscribe()
  }, [])

  const startGame = (nextMode: Mode) => {
    setMode(nextMode); setGame(new Chess()); history.current = []; setSelected(null); setLegalTargets([]); setLastMove(null); setReview(null); setThinking(false); setFlipped(false); setPage('game')
  }

  const updateReview = async (beforeFen: string, afterFen: string, san: string) => {
    setReview({ label: 'good', explanation: lang === 'ar' ? 'جارٍ تحليل النقلة بواسطة Stockfish…' : 'Stockfish is reviewing your move…' })
    try {
      const depth = difficulty === 'hard' ? 13 : 9
      const rootResult = await command(beforeFen, depth)
      const before = new Chess(beforeFen)
      const bestSan = rootResult.bestMove && rootResult.bestMove !== '(none)' && rootResult.bestMove !== '0000'
        ? before.move({ from: rootResult.bestMove.slice(0,2), to: rootResult.bestMove.slice(2,4), promotion: (rootResult.bestMove[4] || 'q') as PieceSymbol }).san
        : ''
      const playedResult = await command(afterFen, depth)
      const loss = rootResult.scoreCp !== null && playedResult.scoreCp !== null
        ? Math.max(0, rootResult.scoreCp + playedResult.scoreCp)
        : null
      let label: TranslationKey = 'good'
      if (loss !== null) {
        if (loss <= 20) label = 'excellent'
        else if (loss <= 70) label = 'good'
        else if (loss <= 150) label = 'inaccuracy'
        else if (loss <= 300) label = 'mistake'
        else label = 'blunder'
      }
      const descriptions: Partial<Record<TranslationKey, string>> = {
  excellent: lang === 'ar'
    ? 'نقلة ممتازة؛ حافظت على تقييم الموقف.'
    : 'Excellent move — you preserved the position’s evaluation.',

  good: lang === 'ar'
    ? 'نقلة جيدة مع خسارة بسيطة في التقييم.'
    : 'A good move with only a small evaluation loss.',

  inaccuracy: lang === 'ar'
    ? 'نقلة غير دقيقة؛ كان هناك خيار أقوى.'
    : 'An inaccuracy; a stronger continuation was available.',

  mistake: lang === 'ar'
    ? 'هذه النقلة أضعفت موقفك بشكل ملحوظ.'
    : 'This move noticeably worsened your position.',

  blunder: lang === 'ar'
    ? 'خطأ فادح؛ أضعفت موقفك بشكل كبير.'
    : 'A blunder that significantly worsened your position.',
};
      const hasBetterMove = Boolean(bestSan && bestSan !== san)
      const explanation = `${descriptions[label]}${hasBetterMove ? (lang === 'ar' ? ` النقلة الأفضل: ${bestSan}.` : ` Better move: ${bestSan}.`) : ''}`
      setReview({ label, explanation, best: hasBetterMove ? bestSan : undefined })
    } catch {
      setReview({ label: 'good', explanation: tr('evaluationUnavailable') })
    }
  }

  const doMove = async (from: Square, to: Square) => {
    const beforeFen = game.fen()
    const piece = game.get(from)
    if (!piece) return
    let promotion: string | undefined
    if (piece.type === 'p' && (to.endsWith('8') || to.endsWith('1'))) {
      const choice = window.prompt(`${tr('promotionPrompt')} (q/r/b/n)`, 'q')?.toLowerCase()
      promotion = ['q','r','b','n'].includes(choice || '') ? choice! : 'q'
    }
    try {
      const move = game.move({ from, to, ...(promotion ? { promotion } : {}) })
      if (!move) return
      history.current.push(beforeFen)
      const next = new Chess(game.fen())
      setGame(next); setLastMove({ from, to }); setSelected(null); setLegalTargets([])
      setReview(null)
      if (mode === 'ai' && next.turn() === 'b' && !next.isGameOver()) {
        setThinking(true)
        // Review the human move before the computer replies.
        await updateReview(beforeFen, next.fen(), move.san)
        try {
          const result = await command(next.fen(), difficulty === 'hard' ? 15 : 10)
          const uci = result.bestMove
          if (!uci || uci === '(none)' || uci === '0000') throw new Error('No engine move')
          const aiMove = next.move({ from: uci.slice(0,2), to: uci.slice(2,4), promotion: (uci[4] || 'q') as PieceSymbol })
          if (aiMove) { history.current.push(next.fen()); setGame(new Chess(next.fen())); setLastMove({ from: aiMove.from, to: aiMove.to }) }
        } catch { setNotice(tr('engineError')) }
        finally { setThinking(false) }
      } else {
        void updateReview(beforeFen, next.fen(), move.san)
      }
    } catch { /* Invalid moves are rejected by chess.js. */ }
  }

  const onSquare = (square: Square) => {
    if (thinking || gameOver) return
    if (mode === 'ai' && game.turn() === 'b') return
    const piece = game.get(square)
    if (selected && legalTargets.includes(square)) { void doMove(selected, square); return }
    if (piece && piece.color === game.turn()) {
      setSelected(square)
      setLegalTargets(game.moves({ square, verbose: true }).map((move) => move.to))
    } else { setSelected(null); setLegalTargets([]) }
  }

  const undo = () => {
    if (thinking || history.current.length === 0) return
    let fen = history.current.pop()!
    if (mode === 'ai' && game.turn() === 'w' && history.current.length > 0) fen = history.current.pop()!
    const restored = new Chess(fen)
    setGame(restored); setLastMove(null); setSelected(null); setLegalTargets([]); setReview(null)
  }
  const authSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setNotice(tr('configMissing')); return }
    setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { data: { username } } })
      : await supabase.auth.signInWithPassword({ email, password })
    if (result.error) setNotice(`${tr('authError')} ${result.error.message}`)
    else { setUser(result.data.user); setNotice(authMode === 'signup' ? 'Account created. Check your email if confirmation is enabled.' : tr('signedIn')) }
  }
  const logout = async () => { await supabase?.auth.signOut(); setUser(null); setPage('home') }
  const saveProfile = async () => {
    if (!supabase || !user) return
    const { error } = await supabase.from('profiles').upsert({ id: user.id, username: profileName }, { onConflict: 'id' })
    setNotice(error ? error.message : 'Profile saved.')
  }
  const boardLabels = useMemo(() => ({ white: tr('white'), black: tr('black') }), [lang])

  return <div className="app-shell" dir={isArabic ? 'rtl' : 'ltr'}>
    <header className="topbar">
      <button className="brand" onClick={() => setPage('home')}><span className="brand-mark"><Crown size={21}/></span><span>ChessUp</span></button>
      <div className="top-actions">
        <button className="nav-button" onClick={() => setPage('rules')}><BookOpen size={17}/><span>{tr('learn')}</span></button>
        <button className="nav-button" onClick={() => setPage('account')}><UserRound size={17}/><span>{tr('account')}</span></button>
        <button className="language-button" onClick={() => setLang(isArabic ? 'en' : 'ar')}><Globe2 size={17}/>{isArabic ? 'English' : 'العربية'}</button>
      </div>
    </header>

    {page === 'home' && <main className="home-page">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={15}/> {tr('tagline')}</div>
          <h1>{isArabic ? 'خطوتك التالية نحو' : 'Your next move is'}<br/><span>{isArabic ? 'إتقان الشطرنج.' : 'a smarter game.'}</span></h1>
          <p>{isArabic ? 'العب مع صديق أو تحدَّ الكمبيوتر، وتعلّم قواعد اللعبة خطوة بخطوة.' : 'Play a friend or challenge the computer. Learn the rules and sharpen your game, one move at a time.'}</p>
          <button className="primary-button" onClick={() => setPage('home')}>{tr('play')} <ArrowLeft size={18}/></button>
        </div>
        <div className="hero-board" aria-hidden="true"><div className="hero-chess">♜ ♞ ♝ ♛<br/>♟ ♟ ♟ ♟<br/><span>♙ ♙ ♙ ♙</span><br/><span>♖ ♘ ♗ ♕</span></div></div>
      </section>
      <section className="mode-section">
        <div className="section-heading"><div><span className="eyebrow">{tr('chooseMode')}</span><h2>{isArabic ? 'كيف تريد أن تلعب؟' : 'Choose your challenge'}</h2></div></div>
        <div className="mode-grid">
          <button className="mode-card" onClick={() => startGame('local')}><span className="mode-icon"><Swords/></span><h3>{tr('local')}</h3><p>{isArabic ? 'مرّر الجهاز وتناوبوا على اللعب.' : 'Take turns on the same device.'}</p><span className="card-arrow">↗</span></button>
          <button className="mode-card" onClick={() => startGame('ai')}><span className="mode-icon"><Bot/></span><h3>{tr('ai')}</h3><p>{isArabic ? 'اختر مستوى التحدي وابدأ اللعب.' : 'Choose a difficulty and test your skills.'}</p><div className="difficulty-row"><span onClick={(e) => { e.stopPropagation(); setDifficulty('medium'); startGame('ai') }}>{tr('medium')}</span><span onClick={(e) => { e.stopPropagation(); setDifficulty('hard'); startGame('ai') }}>{tr('hard')}</span></div></button>
          <button className="mode-card learn-card" onClick={() => setPage('rules')}><span className="mode-icon"><BookOpen/></span><h3>{tr('learn')}</h3><p>{isArabic ? 'افهم حركة كل قطعة والقواعد الخاصة.' : 'Understand every piece and special rule.'}</p><span className="card-arrow">↗</span></button>
        </div>
      </section>
    </main>}

    {page === 'game' && <main className="content-page">
      <div className="page-title-row"><button className="back-button" onClick={() => setPage('home')}><ArrowLeft size={17}/>{tr('back')}</button><div className="game-mode-label">{mode === 'ai' ? <Bot size={16}/> : <Swords size={16}/>} {mode === 'ai' ? tr('ai') : tr('local')}</div></div>
      <div className="game-layout">
        <section className="board-panel">
          <div className="player-strip"><span className="avatar dark-avatar">{mode === 'ai' ? '♟' : '♚'}</span><div><b>{mode === 'ai' ? 'ChessUp AI' : boardLabels.black}</b><small>{tr('black')}</small></div><span className="player-turn">{game.turn() === 'b' ? '●' : ''}</span></div>
          <ChessBoard game={game} selected={selected} legalTargets={legalTargets} lastMove={lastMove} flipped={flipped} onSquare={onSquare}/>
          <div className="player-strip"><span className="avatar light-avatar">♙</span><div><b>{mode === 'ai' ? (user?.email?.split('@')[0] || 'You') : boardLabels.white}</b><small>{tr('white')}</small></div><span className="player-turn">{game.turn() === 'w' ? '●' : ''}</span></div>
        </section>
        <aside className="game-sidebar">
          <div className="status-card"><span className="status-dot"/><div><small>{gameOver ? tr('gameOver') : isArabic ? 'حالة المباراة' : 'GAME STATUS'}</small><h3>{gameOver ? (game.isCheckmate() ? (game.turn() === 'w' ? tr('blackWins') : tr('whiteWins')) : status) : status}</h3></div></div>
          {mode === 'ai' && <div className="difficulty-control"><label>{isArabic ? 'مستوى الكمبيوتر' : 'COMPUTER LEVEL'}</label><div className="segmented"><button className={difficulty === 'medium' ? 'active' : ''} onClick={() => setDifficulty('medium')}>{tr('medium')}</button><button className={difficulty === 'hard' ? 'active' : ''} onClick={() => setDifficulty('hard')}>{tr('hard')}</button></div></div>}
          <div className="review-card"><div className="review-title"><span><Sparkles size={16}/>{tr('evaluation')}</span><span className="engine-label">STOCKFISH</span></div>
            {thinking && <p className="thinking"><span className="spinner"/>{tr('thinking')}</p>}
            {!review && !thinking && <p className="muted">{tr('waiting')}</p>}
            {review && <><div className={`review-grade grade-${review.label}`}><span className="grade-icon">✦</span>{tr(review.label)}</div><p>{review.explanation}</p>{review.best && <div className="best-move"><small>{tr('bestMove')}</small><strong>{review.best}</strong></div>}</>}
            {!engineReady && !engineError && <small className="engine-wait">Starting chess engine…</small>}
            {engineError && <small className="error-text">{tr('engineError')}</small>}
          </div>
          <div className="game-controls"><button onClick={undo} disabled={thinking || history.current.length === 0}><RotateCcw size={16}/>{tr('undo')}</button><button onClick={() => setFlipped(!flipped)}><RotateCcw size={16}/>{isArabic ? 'قلب الرقعة' : 'Flip board'}</button><button className="new-game" onClick={() => startGame(mode)}>{tr('newGame')}</button></div>
          <div className="move-list"><label>{isArabic ? 'سجل النقلات' : 'MOVE HISTORY'}</label><div>{game.history().length ? game.history().map((move, i) => <span key={i}>{i % 2 === 0 ? `${Math.floor(i/2)+1}.` : ''} {move}</span>) : <small className="muted">—</small>}</div></div>
        </aside>
      </div>
    </main>}

    {page === 'rules' && <main className="content-page rules-page">
      <button className="back-button" onClick={() => setPage('home')}><ArrowLeft size={17}/>{tr('back')}</button>
      <div className="rules-intro"><span className="eyebrow"><BookOpen size={15}/>{isArabic ? 'دليل المبتدئين' : 'BEGINNER GUIDE'}</span><h1>{tr('rulesTitle')}</h1><p>{isArabic ? 'تعرّف على القطع وكيفية التحرك بها.' : 'Learn the pieces, their moves, and the rules that make chess unique.'}</p></div>
      <h2>{tr('pieces')}</h2><div className="piece-grid">
        {(['king','queen','rook','bishop','knight','pawn'] as const).map((piece) => {
          const symbols: Record<string,string> = { king:'♔',queen:'♕',rook:'♖',bishop:'♗',knight:'♘',pawn:'♙' }
          const descKey = `${piece}Text` as TranslationKey
          return <article className="piece-card" key={piece}><span>{symbols[piece]}</span><div><h3>{tr(piece)}</h3><p>{tr(descKey)}</p></div></article>
        })}
      </div>
      <h2>{tr('special')}</h2><div className="special-grid">
        {(['castling','ep','promotion','check','draws'] as const).map((key) => <article className="special-card" key={key}><h3>{tr(key)}</h3><p>{tr(`${key}Text` as TranslationKey)}</p></article>)}
      </div>
    </main>}

    {page === 'account' && <main className="content-page account-page">
      <button className="back-button" onClick={() => setPage('home')}><ArrowLeft size={17}/>{tr('back')}</button>
      <section className="account-card"><div className="account-icon"><UserRound size={25}/></div><h1>{user ? tr('profile') : tr('account')}</h1>
        {!hasSupabaseConfig && <p className="notice">{tr('configMissing')}</p>}
        {user ? <><p className="muted">{user.email}</p><label>{tr('username')}</label><input value={profileName || user.user_metadata?.username || ''} onChange={e => setProfileName(e.target.value)} placeholder={tr('username')}/><button className="primary-button full" onClick={saveProfile}>{tr('save')}</button><button className="secondary-button full" onClick={logout}><LogOut size={16}/>{tr('logout')}</button></>
          : <form onSubmit={authSubmit}><div className="auth-tabs"><button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>{tr('signIn')}</button><button type="button" className={authMode === 'signup' ? 'active' : ''} onClick={() => setAuthMode('signup')}>{tr('signUp')}</button></div>
            {authMode === 'signup' && <><label>{tr('username')}</label><input value={username} onChange={e => setUsername(e.target.value)} required minLength={2}/></>}
            <label>{tr('email')}</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} required/>
            <label>{tr('password')}</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6}/>
            <button className="primary-button full" type="submit">{authMode === 'login' ? tr('signIn') : tr('signUp')}</button>
            <p className="switch-auth">{authMode === 'login' ? tr('noAccount') : tr('haveAccount')} <button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}>{authMode === 'login' ? tr('signUp') : tr('signIn')}</button></p>
          </form>}
        {notice && <p className="notice">{notice}</p>}
      </section>
    </main>}

    <footer><span>© 2026 ChessUp</span><span>{tr('tagline')}</span></footer>
  </div>
}
export default App
