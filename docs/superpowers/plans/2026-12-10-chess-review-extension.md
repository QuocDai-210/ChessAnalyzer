# Stockfish Game Review Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chrome extension that, after a chess.com game ends, opens a Game Review page (board, labelled moves, accuracy, graph, key moments, Coach, Retry) driven by the local Stockfish 19 binary with every engine and scoring parameter adjustable.

**Architecture:** MV3 extension, no bundler, ES modules. Pure logic lives in `extension/lib/*.js` (tested with `node --test`). A Node native-messaging host (`host/`) spawns the Stockfish binary and relays whitelisted UCI lines. The review page talks to the host directly with `chrome.runtime.connectNative` (design's `background.js` shrinks to a tab-opener).

**Tech Stack:** Chrome stable, Node 26, chess.js 1.4.0 (rules/SAN), chessground 9.2.1 (board), `node:test`.

**Spec:** `/home/quocdai210/chess/docs/superpowers/specs/2026-12-10-chess-review-extension-design.md`

## Global Constraints

- Project root `/home/quocdai210/chess`; extension in `extension/`, host in `host/`, tests in `test/`. Stockfish binary: `/home/quocdai210/chess/stockfish/stockfish-linux-x86-64-universal` (Stockfish 19, Linux x86-64 only).
- Chrome stable (`/usr/bin/google-chrome-stable`), Manifest V3, no bundler, no framework; ES modules; vendored `chess.js`/`chessground` built files copied into `extension/vendor/`.
- Not a git repository: there are no commit steps; each task ends at a passing verification.
- Fixed extension ID via `"key"` in `manifest.json`; host manifest `allowed_origins` contains only `chrome-extension://<that id>/`; host name `com.chessreview.stockfish`, installed to `~/.config/google-chrome/NativeMessagingHosts/`.
- Host whitelist of UCI commands: `uci`, `isready`, `setoption`, `ucinewgame`, `position`, `go`, `stop`. `setoption` for `Debug Log File` is rejected.
- Loss unit is *expected points* = win% difference / 100 for the side that moved. Default thresholds: Best 0, Excellent ≤0.02, Good ≤0.05, Inaccuracy ≤0.10, Mistake ≤0.20, Blunder >0.20.
- win% from cp: `50 + 50*(2/(1+exp(-k*cp)) - 1)`, default `k = 0.00368208`. Mate → 100 / 0. Alternative source: engine WDL (`UCI_ShowWDL`).
- Per-move accuracy: `103.1668*exp(-0.04354*(winBefore-winAfter)) - 3.1669`, clamped 0..100, where win values are 0..100 for the mover; factor `0.04354` is a parameter.
- Classification labels (exact strings): `brilliant great best excellent good book forced inaccuracy mistake miss blunder`.
- UI text Vietnamese; classification names in English as on chess.com. Rating shown is labelled "ước tính". Review button never appears for unfinished games.

## Review Focus

- PGN with comments/clock tags `{[%clk ...]}`, variations, NAGs, promotions, castling, en passant, or a `[FEN]`/`[SetUp]` start position: parse correctly, analysis must not crash. (Task 9)
- Game ends in checkmate/stalemate: the terminal position is never sent to the engine; mate move scores as win 100, stalemate 50. (Task 9)
- Games of 0, 1 or 2 plies: show a clear message or a valid short review; no NaN accuracy. (Tasks 5, 9)
- Positions with fewer legal moves than MultiPV (e.g. 1 legal move): fewer `lines` than requested must not break classification (`forced`). (Tasks 6, 7)
- Host missing/not installed, engine crash, or Cancel mid-run: error shown with the install hint; run stops; no hung promise. (Tasks 3, 4, 10)

---

### Task 1: Scaffold, vendor libraries, extension ID

**Files:**
- Create: `package.json` (`"type":"module"`, script `"test": "node --test test/"`), `extension/manifest.json`, `extension/vendor/chess.js`, `extension/vendor/chessground/` (js + css + piece/board assets), `scripts/ext-id.js`
- Test: `test/manifest.test.js`

**Interfaces:**
- Produces: `extension/vendor/chess.js` exporting `Chess`; `extension/vendor/chessground/chessground.js` exporting `Chessground`; extension ID constant written to `host/extension-id.txt`.

- [ ] **Step 1: Write test** `manifest.json is MV3 and declares nativeMessaging, storage, unlimitedStorage`; `extension id derived from manifest.key equals host/extension-id.txt` (derivation: SHA-256 of DER public key, first 16 bytes, hex mapped 0-f→a-p).
- [ ] **Step 2: Run** `npm test` → FAIL (files missing).
- [ ] **Step 3:** In a scratch dir (not the project) `npm i chess.js@1.4.0 chessground@9.2.1`; copy the ESM builds and chessground CSS/assets into `extension/vendor/`. Generate an RSA key with `openssl`, put the base64 public key into `manifest.json` `"key"`, implement `scripts/ext-id.js` printing the ID and writing `host/extension-id.txt`. Manifest: `permissions: ["nativeMessaging","storage","unlimitedStorage"]`, `host_permissions: ["https://api.chess.com/*","https://www.chess.com/*"]`, `content_scripts` for `https://www.chess.com/game/*` and `/analysis/game/*` → `content.js`, `background.service_worker: background.js` (module), `web_accessible_resources` none.
- [ ] **Step 4: Run** `npm test` → PASS.

### Task 2: UCI line parsing

**Files:**
- Create: `extension/lib/uci-parse.js`
- Test: `test/uci-parse.test.js`

**Interfaces:**
- Produces:
  - `parseOption(line: string): {name:string, type:'spin'|'check'|'string'|'button'|'combo', default?:string|number|boolean, min?:number, max?:number, vars?:string[]} | null`
  - `parseInfo(line: string): {depth?:number, seldepth?:number, multipv:number, score?:{cp?:number, mate?:number, bound?:'lower'|'upper'}, wdl?:[number,number,number], nodes?:number, nps?:number, time?:number, pv:string[]} | null` (null for `info string ...` and lines with no `score`/`pv`)
  - `parseBestmove(line: string): {best:string, ponder?:string} | null`

- [ ] **Step 1: Write tests** using the real strings: `option name Threads type spin default 1 min 1 max 1024` → `{name:'Threads',type:'spin',default:1,min:1,max:1024}`; `option name Debug Log File type string default <empty>` → name has spaces, default `''`; `option name Clear Hash type button` → type `button`; `option name Ponder type check default false` → default `false`; `info depth 20 seldepth 28 multipv 2 score cp -35 wdl 120 780 100 nodes 123456 nps 900000 time 137 pv e2e4 e7e5 g1f3` parsed field by field; `score mate -3` → `{mate:-3}`; `bestmove e2e4 ponder e7e5`; `info string NNUE evaluation using ...` → null.
- [ ] **Step 2:** Run `node --test test/uci-parse.test.js` → FAIL.
- [ ] **Step 3:** Implement the three functions (token scan; option names run until the `type` token).
- [ ] **Step 4:** Run → PASS.

### Task 3: Native messaging host

**Files:**
- Create: `host/framing.js`, `host/whitelist.js`, `host/host.js` (shebang `#!/usr/bin/env node`, executable), `host/config.json` (`{"engine":"/home/quocdai210/chess/stockfish/stockfish-linux-x86-64-universal"}`), `host/install.sh`
- Test: `test/framing.test.js`, `test/whitelist.test.js`, `test/host.integration.test.js`

**Interfaces:**
- Produces:
  - `framing.encode(obj): Buffer` (4-byte little-endian length + UTF-8 JSON); `framing.createDecoder(onMessage: (obj)=>void): (chunk: Buffer)=>void` (handles split and coalesced chunks).
  - `whitelist.allowed(line: string): boolean`.
  - Wire protocol, extension → host: `{t:'cmd', line:string}`; host → extension: `{t:'line', line:string}` (each engine stdout line), `{t:'exit', code:number|null}`, `{t:'error', message:string}`. Rejected command → `{t:'error', message:'command not allowed: <first token>'}`.

- [ ] **Step 1: Write tests.** Framing: round-trip; a message split across 3 chunks; two messages in one chunk. Whitelist: `allowed('go depth 10')`, `allowed('setoption name Hash value 64')` true; `allowed('quit')`, `allowed('setoption name Debug Log File value /tmp/x')`, `allowed('uci\nquit')` (embedded newline) false. Integration: spawn `host/host.js` as a child, write framed `{t:'cmd',line:'uci'}`, expect a `line` message `uciok` within 10 s; send `position startpos` and `go depth 8`, expect a `line` starting `bestmove`; send `{t:'cmd',line:'quit'}`, expect `error`.
- [ ] **Step 2:** Run `npm test` → FAIL.
- [ ] **Step 3:** Implement. `host.js` reads `config.json`, spawns the engine, pipes framed stdin commands (appending `\n`), splits engine stdout into lines, kills the engine when stdin closes, reports engine exit/spawn failure as `exit`/`error`. `install.sh` runs `scripts/ext-id.js`, writes the host manifest (`name`, `description`, absolute `path` to `host.js`, `type:"stdio"`, `allowed_origins`) to `~/.config/google-chrome/NativeMessagingHosts/com.chessreview.stockfish.json`, `chmod +x` host.js, and prints what it wrote.
- [ ] **Step 4:** Run `npm test` → PASS. Run `bash host/install.sh` and confirm the JSON file exists and its `path` is executable.

### Task 4: Engine client

**Files:**
- Create: `extension/lib/engine.js`
- Test: `test/engine.test.js` (fake transport)

**Interfaces:**
- Consumes: `parseOption`, `parseInfo`, `parseBestmove` (Task 2); wire protocol (Task 3).
- Produces: `class Engine` with constructor `new Engine(transport)` where `transport = { send(msg:object): void, onMessage(cb:(msg:object)=>void): void, close(): void }`; and `connectNativeTransport(): transport` (wraps `chrome.runtime.connectNative('com.chessreview.stockfish')`, not unit-tested).
  - `engine.init(): Promise<UciOption[]>` — sends `uci`, resolves with parsed options at `uciok`; rejects on `error`/`exit`/no reply within 5 s with message containing `bash host/install.sh`.
  - `engine.setOption(name: string, value: string|number|boolean|null): void` — `null` value sends a button option without `value`.
  - `engine.analyze(fen: string, limit: {kind:'depth'|'movetime'|'nodes', value:number}, multipv: number, onInfo?: (info)=>void): Promise<{lines: Info[], best: string|null}>` — sends `setoption MultiPV`, `position fen …`, `go depth|movetime|nodes N`; `lines` holds the last info per `multipv` index at `bestmove`, ordered by multipv; only one search at a time (second call rejects).
  - `engine.stop(): void` — sends `stop`; pending `analyze` still resolves with `bestmove`.
  - `engine.newGame(): Promise<void>` — `ucinewgame` + `isready`/`readyok`.

- [ ] **Step 1: Write tests** with a scripted fake transport: `init` returns the option list from scripted lines and rejects when the transport emits `{t:'error'}`; `analyze` emits `setoption name MultiPV value 3`, `position fen <fen>`, `go depth 12` in order and returns 3 lines sorted by multipv; `limit.kind:'movetime'` produces `go movetime 500`; fewer infos than multipv (1 legal move) returns what arrived; a second concurrent `analyze` rejects; `exit` message during analyze rejects it.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (line-driven state machine; promise per pending command).
- [ ] **Step 4:** Run → PASS.

### Task 5: Win%, accuracy

**Files:**
- Create: `extension/lib/score.js`
- Test: `test/score.test.js`

**Interfaces:**
- Produces:
  - `winPct(score: {cp?:number, mate?:number}, wdl?: [number,number,number], opts: {source:'logistic'|'wdl', k:number}): number` — win% 0..100 for the side to move; `mate>0` → 100, `mate<0` → 0, `mate===0` → 0; `source:'wdl'` uses `(w + d/2)/10` when `wdl` is present, else falls back to logistic.
  - `moveAccuracy(winBefore: number, winAfter: number, factor: number): number`
  - `gameAccuracy(perMove: {acc:number, winBefore:number}[]): number | null` — weighted mean of per-move accuracy with weight = clamp(stddev of win% over a sliding window of 3 plies centred on the move, 0.5, 12) averaged with the plain harmonic mean (lichess method); `null` for empty input.
  - `estimateRating(accuracy: number | null): number | null` — piecewise-linear table: 40→400, 60→800, 75→1200, 85→1600, 92→2000, 96→2400, 99→2800; `null` stays `null`.

- [ ] **Step 1: Write tests:** `winPct({cp:0}, undefined, {source:'logistic',k:0.00368208})` = 50 (±1e-9); `{cp:100}` ≈ 59.1 (±0.1); `{cp:-100}` ≈ 40.9; `{mate:3}` = 100; `{mate:-2}` = 0; wdl `[600,300,100]` with source wdl = 75; `moveAccuracy(50,50,0.04354)` ≈ 100 (±0.01), `moveAccuracy(80,20,0.04354)` < 10, never outside 0..100; `gameAccuracy([])` = null; one-element input returns a finite number; `estimateRating(85)` = 1600, `estimateRating(70)` strictly between 800 and 1200.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.

### Task 6: Base classification

**Files:**
- Create: `extension/lib/classify.js`
- Test: `test/classify.test.js`

**Interfaces:**
- Consumes: `winPct` (Task 5).
- Produces: `DEFAULT_CLASSIFY = {thresholds:{excellent:0.02, good:0.05, inaccuracy:0.10, mistake:0.20}, missMinLoss:0.10, source:'logistic', k:0.00368208, bookEnabled:true, bookMaxPly:30}` and
  `classifyMove(m: MoveInput, opts: typeof DEFAULT_CLASSIFY): {label: Label, loss: number, winBefore: number, winAfter: number}` where
  `MoveInput = {ply:number, color:'w'|'b', playedUci:string, legalCount:number, isBook:boolean, before:PosEval, after:PosEval|null, prevLabel:Label|null}` and
  `PosEval = {lines: {multipv:number, score:{cp?:number,mate?:number}, wdl?:[number,number,number], pv:string[]}[]}` (scores from the side to move's view in that position). `after === null` means the move ended the game (mate → mover win 100; the caller passes `after:{terminal:'mate'|'stalemate'}` instead — see Task 9; `classifyMove` treats `{terminal:'mate'}` as winAfter 100 and `{terminal:'stalemate'}` as 50).
  Precedence: `forced` (legalCount 1) > `book` (isBook, bookEnabled, ply ≤ bookMaxPly) > `miss` > threshold labels. `best` when playedUci equals `before.lines[0].pv[0]` or loss ≤ 0.
  `winBefore` = win% of the mover from `before.lines[0]`; `winAfter` = 100 − win% of `after.lines[0]` (opponent to move). `loss = max(0,(winBefore−winAfter)/100)`.
  `miss` = `prevLabel` in `{mistake, blunder}` **and** `loss ≥ missMinLoss` **and** label would otherwise be `inaccuracy`/`mistake`/`blunder`.

- [ ] **Step 1: Write tests (table-driven):** best move (played = pv[0]) → `best`; cp +50 before, played gives opponent cp −50 after (loss 0) → `best`; loss 0.01 → `excellent`; 0.04 → `good`; 0.08 → `inaccuracy`; 0.15 → `mistake`; 0.30 → `blunder`; boundaries inclusive (0.02 → excellent, 0.05 → good); `legalCount:1` → `forced` even if loss large; `isBook:true, ply:6` → `book`, `ply:40` with `bookMaxPly:30` → not book; `prevLabel:'blunder'` + loss 0.12 → `miss`; `prevLabel:'blunder'` + loss 0.01 → not miss; thresholds overridable through `opts`; mate before (+3) and played move leaves mate-in-3 for opponent (after mate −… winAfter 0) → `blunder`; `after:{terminal:'mate'}` → `best`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.

### Task 7: Great and Brilliant heuristics

**Files:**
- Create: `extension/lib/special.js`
- Test: `test/special.test.js`

**Interfaces:**
- Consumes: `Chess` from vendored chess.js, `winPct`, `MoveInput` (Task 6).
- Produces:
  - `isSacrifice(fenBefore: string, uci: string): boolean` — true when, after the move, the opponent has a capture sequence (opponent captures, mover recaptures once if possible) leaving the mover ≥ 2 material points down vs. before (P=1,N=B=3,R=5,Q=9); promotions and plain recaptures that restore material are not sacrifices.
  - `isGreat(m: MoveInput, base: {label:Label, loss:number, winBefore:number, winAfter:number}, opts: {greatGap:number}): boolean` — requires `before.lines.length ≥ 2`; true when base label is `best` and either (a) `win(lines[0]) − win(lines[1]) ≥ greatGap` (default 0.15 → 15 win%) or (b) mover's `winBefore < 40` and `winAfter ≥ 45` (swing out of a bad position).
  - `isBrilliant(m, base, fenBefore: string, opts: {brilliantMaxWinAfter:number}): boolean` — true when label in `best|excellent`, `isSacrifice` is true, `winAfter ≥ 50`, and `winAfter ≤ brilliantMaxWinAfter` (default 97, i.e. not already trivially winning)… and the position before was not already ≥ 97 for the mover.
  - `applySpecial(m, base, fenBefore, opts): Label` — `brilliant` wins over `great`; returns `base.label` when neither applies; never changes `forced`, `book`, `miss`, or labels worse than `excellent`.

- [ ] **Step 1: Write tests:** `isSacrifice('4k3/3r4/8/8/8/8/8/3QK3 w - - 0 1','d1d7')` true (Q for R); `isSacrifice('4k3/8/8/8/8/8/8/3QK3 w - - 0 1','d1d4')` false; `isSacrifice('4k3/8/8/8/8/8/8/3QK3 w - - 0 1','d1d7')` true; `isGreat` with two lines whose win% differ by 20 and played = best → true, with differ 5 → false, with only 1 line → false; `isBrilliant` true for a best-labelled sacrifice with winAfter 70, false when winAfter 99; `applySpecial` leaves `forced` unchanged and never upgrades `good`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with chess.js move generation (`moves({verbose:true})`, material count from `board()`).
- [ ] **Step 4:** Run → PASS.

### Task 8: Openings data and lookup

**Files:**
- Create: `scripts/build-openings.js`, `extension/data/openings.json`, `extension/lib/openings.js`
- Test: `test/openings.test.js`

**Interfaces:**
- Produces: `epd(fen: string): string` (first four FEN fields, en-passant square kept only when a legal en-passant capture exists in chess.js); `loadOpenings(json: Record<string,{eco:string,name:string}>): void`; `lookup(fen: string): {eco:string,name:string} | null`; `isBook(fen: string): boolean`. `openings.json` maps EPD → `{eco, name}`.

- [ ] **Step 1: Write tests:** after `1.e4 e5 2.Nf3 Nc6 3.Bb5` `lookup(fen).name` contains `Ruy Lopez` and `eco` starts with `C6`; start position → `null`; a random middlegame FEN → `null`; `isBook` agrees with `lookup`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `scripts/build-openings.js` downloads `https://raw.githubusercontent.com/lichess-org/chess-openings/master/{a,b,c,d,e}.tsv` (columns `eco`, `name`, `pgn`), plays each PGN with chess.js, stores the final EPD → `{eco,name}` (longest line wins on duplicate EPD) into `extension/data/openings.json`. Run it once. Implement `openings.js`.
- [ ] **Step 4:** Run → PASS.

### Task 9: Game analyzer pipeline

**Files:**
- Create: `extension/lib/analyzer.js`
- Test: `test/analyzer.test.js` (fake engine)

**Interfaces:**
- Consumes: `Engine.analyze` shape (Task 4), `classifyMove` (6), `applySpecial` (7), `lookup/isBook` (8), `winPct/moveAccuracy/gameAccuracy/estimateRating` (5), `Chess`.
- Produces:
  - `parseGame(pgn: string): {headers: Record<string,string>, startFen: string, moves: {san:string, uci:string, color:'w'|'b', fenBefore:string, fenAfter:string, legalCount:number}[]}` — throws `Error('PGN không hợp lệ')` on unparsable input; strips comments/variations; honours `[SetUp "1"][FEN]`.
  - `analyzeGame(game: ReturnType<typeof parseGame>, engine: {analyze: Engine['analyze']}, params: ReviewParams, hooks?: {onProgress?:(done:number,total:number)=>void, signal?:AbortSignal}): Promise<ReviewResult>` where
    `ReviewParams = {limit:{kind,value}, multipv:number, classify: typeof DEFAULT_CLASSIFY & {greatEnabled:boolean, brilliantEnabled:boolean, greatGap:number, brilliantMaxWinAfter:number, accuracyFactor:number}}` and
    `ReviewResult = {moves: (move & {label:Label, loss:number, winBefore:number, winAfter:number, evalAfter:{cp?:number,mate?:number}, best:{uci:string,san:string}|null, pv:string[], opening:{eco,name}|null})[], graph:number[], accuracy:{w:number|null,b:number|null}, rating:{w:number|null,b:number|null}, counts:{w:Record<Label,number>,b:Record<Label,number>}, keyMoments:number[], opening:{eco,name}|null}` — `graph` has length N+1: `graph[0]` is white's win% at the start position, `graph[i]` after ply i.
  - Analysis runs once per distinct non-terminal position (N+1 searches max); terminal positions (checkmate/stalemate after the last move) are not sent to the engine and are passed to `classifyMove` as `after:{terminal}`; `signal.abort()` rejects with an `AbortError` and stops further searches; `keyMoments` = plies labelled `brilliant great miss mistake blunder`.

- [ ] **Step 1: Write tests** with a fake engine returning scripted lines per FEN: fool's-mate game `1.f3 e5 2.g4 Qh4#` → 4 moves, engine called ≤ 4 times (never for the mated position), last move label `best`, white's `g4`/`f3` labelled worse than `good` with a script that gives black a mating score; PGN with `{[%clk 0:03:00]}` comments and a variation parses to the same moves as the clean PGN; `[SetUp "1"][FEN "…"]` start respected; promotion `e8=Q` and castling `O-O` parse (uci `e7e8q`, `e1g1`); empty movetext → `parseGame` returns zero moves and `analyzeGame` returns `accuracy:{w:null,b:null}` without calling the engine; garbage input → throws `PGN không hợp lệ`; abort after the first search → rejects `AbortError` and engine call count stays 1; `onProgress` called with increasing `done` up to `total`; position with one legal move → label `forced`, and an engine reply with fewer lines than `multipv` does not throw.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (sequential searches; map `evalAfter` to white's view for the graph; `best.san` derived with chess.js from `pv[0]` at `fenBefore`).
- [ ] **Step 4:** Run → PASS.

### Task 10: Parameters and presets

**Files:**
- Create: `extension/lib/params.js`
- Test: `test/params.test.js`

**Interfaces:**
- Consumes: `DEFAULT_CLASSIFY` (Task 6), `ReviewParams` (Task 9).
- Produces: `PRESETS = {fast, balanced, deep}` each a full `{review: ReviewParams, uci: Record<string,string|number|boolean>}`. Defaults: fast = depth 12, MultiPV 2, Threads 2, Hash 64; balanced = depth 18, MultiPV 3, Threads 4, Hash 256; deep = depth 24, MultiPV 3, Threads 8, Hash 1024; Great/Brilliant/Book enabled in all; `greatGap` 0.15; `brilliantMaxWinAfter` 97; `accuracyFactor` 0.04354. `loadParams(storage): Promise<{review, uci}>` (missing keys filled from `balanced`, unknown keys ignored), `saveParams(storage, params): Promise<void>`, where `storage` has the `chrome.storage.local` `get/set` promise API. `paramsHash(params): string` (stable JSON → FNV-1a hex). `validateUci(options: UciOption[], uci: Record<string, any>): Record<string, any>` clamps spin values to min/max, coerces check to boolean, drops names not in `options` and drops `Debug Log File`.

- [ ] **Step 1: Write tests:** `loadParams` on empty storage equals `PRESETS.balanced`; saved partial object merges over defaults; `paramsHash` equal for key-reordered equal objects, different when a threshold changes; `validateUci` clamps `Threads: 5000` to 1024 and `Hash: 0` to 1, drops `Debug Log File` and `Bogus`, converts `'true'` for a check option to `true`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.

### Task 11: Review page shell — board, moves, graph, summary

**Files:**
- Create: `extension/review.html`, `extension/review.css`, `extension/review.js`, `extension/lib/ui-board.js`, `extension/lib/ui-graph.js`
- Test: `test/ui-graph.test.js` (pure helper only)

**Interfaces:**
- Consumes: `Engine`, `connectNativeTransport` (4), `parseGame`, `analyzeGame` (9), `loadParams` (10), `ReviewResult`.
- Produces: `ui-graph.js` exports `graphPoints(graph: number[], width: number, height: number): {x:number,y:number}[]` (y = height·(1 − win/100)); `ui-board.js` exports `mountBoard(el: HTMLElement): {set(fen:string, opts?:{lastMove?:[string,string], arrows?:{from:string,to:string,color:string}[], orientation?:'white'|'black', movable?:{dests: Map<string,string[]>, onMove:(from:string,to:string)=>void}}): void}` wrapping chessground. `review.js` reads the game from `chrome.storage.session` key `pendingGame` (`{pgn:string}`) or from a PGN textarea + "Phân tích" button when nothing is pending.

- [ ] **Step 1: Write test:** `graphPoints([50,100,0], 100, 200)` → `[{x:0,y:100},{x:50,y:0},{x:100,y:200}]`; single-element input does not divide by zero.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement `graphPoints`; then the page: header (player names, result, opening name), board with eval bar (white win% from `graph`), nav buttons ⏮ ◀ ▶ ⏭ and arrow keys, flip button, move list in two columns with a coloured badge per label (colours chosen to resemble chess.com: brilliant teal, great blue, best green, excellent light green, good soft green, book brown, inaccuracy yellow, mistake orange, miss red-orange, blunder red), best-move arrow on the current position when the played move was worse than `good`, clickable SVG eval graph, summary table (accuracy per side, estimated rating "ước tính", label counts per side), key-moments list with prev/next, progress bar with Cancel during analysis, error banner showing the install hint when `engine.init()` rejects.
- [ ] **Step 4:** Run `npm test` → PASS. Manual check (document result in the task output): load `extension/` unpacked in Chrome, open `chrome-extension://<id>/review.html`, paste a 40-move PGN, press Phân tích, confirm progress, labels, graph, accuracy, keyboard navigation.

### Task 12: Parameters panel

**Files:**
- Create: `extension/lib/ui-params.js`; Modify: `extension/review.html`, `extension/review.css`, `extension/review.js`
- Test: `test/ui-params.test.js` (pure helper only)

**Interfaces:**
- Consumes: `UciOption[]` from `engine.init()`, `PRESETS`, `loadParams/saveParams/validateUci/paramsHash` (10).
- Produces: `ui-params.js` exports `fieldFor(option: UciOption): {kind:'number'|'toggle'|'text'|'button'|'select', name, min?, max?, value, step?}` and `mountParamsPanel(el, {options, params, onChange:(params)=>void, onButton:(name)=>void}): void`. Panel sections: Preset buttons (Fast/Balanced/Deep), **Engine UCI** (every option from `uci` except `MultiPV`, with `Debug Log File` hidden, button options such as "Clear Hash" rendered as buttons), **Phân tích** (limit kind/value, MultiPV for review, MultiPV for Explore), **Phân loại** (the thresholds, `missMinLoss`, `greatGap`, `brilliantMaxWinAfter`, toggles for Great/Brilliant/Book, `bookMaxPly`), **Điểm số** (win% source, `k`, `accuracyFactor`). An inline warning shows when `UCI_LimitStrength` is on or `Skill Level` < 20 ("Engine bị giảm sức mạnh, kết quả review kém chính xác"). "Phân tích lại" re-runs with the new params; engine options are sent with `setoption` before the run.

- [ ] **Step 1: Write tests:** `fieldFor` on parsed `Threads` → `{kind:'number',min:1,max:1024,value:1}`; `Ponder` → `toggle`; `SyzygyPath` → `text`; `Clear Hash` → `button`; `Skill Level` → number 0..20.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement helper and panel; persist through `saveParams(chrome.storage.local, …)` on change (debounced 300 ms).
- [ ] **Step 4:** Run `npm test` → PASS. Manual: change Threads/Hash/depth, press Phân tích lại, confirm the host process (`ps -C stockfish-linux-x86-64-universal`) sees the new thread count via `uci` echo (`setoption` accepted) and that a lowered `Skill Level` shows the warning.

### Task 13: Coach text

**Files:**
- Create: `extension/lib/coach.js`; Modify: `extension/review.js`, `extension/review.css`
- Test: `test/coach.test.js`

**Interfaces:**
- Consumes: `ReviewResult.moves[i]`, `Chess`.
- Produces: `coachText(move: ReviewResult['moves'][number], ctx: {playerColor:'w'|'b'|null}): {headline:string, detail:string}` (Vietnamese). Rules: `brilliant`/`great`/`best`/`excellent`/`good` → short praise naming the move; `book` → opening name; `forced` → "Nước duy nhất"; `inaccuracy`/`mistake`/`blunder`/`miss` → names the played SAN, the loss in win% points, the best SAN, and whether the best line leads to mate (`pv` + score) or wins material (best-line capture within the first 2 plies of `pv` that the played move did not make); mate scores shown as "chiếu hết sau N nước".

- [ ] **Step 1: Write tests:** blunder with `best.san:'Qh5#'` and mate score → `headline` contains `Blunder` (and the played SAN), `detail` contains `Qh5#` and `chiếu hết`; `miss` text contains `bỏ lỡ`; `forced` text contains `duy nhất`; `book` with opening `{name:'Ruy Lopez'}` → contains `Ruy Lopez`; `best` never mentions a best-move alternative.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and render the Coach box under the board for the selected ply.
- [ ] **Step 4:** Run → PASS.

### Task 14: Retry mode, Explore mode

**Files:**
- Create: `extension/lib/retry.js`; Modify: `extension/review.js`, `extension/review.html`, `extension/review.css`
- Test: `test/retry.test.js`

**Interfaces:**
- Consumes: `ui-board.mountBoard` (11), `Engine.analyze/stop` (4), `winPct`, `ReviewResult`.
- Produces: `retryTargets(result: ReviewResult, playerColor:'w'|'b'): number[]` (plies of that player labelled `inaccuracy|mistake|blunder|miss`, ascending); `judgeRetry(args:{winBefore:number, winAfterTry:number, thresholds:{good:number}}): 'correct'|'wrong'` (correct when loss/100 ≤ `thresholds.good`; `winAfterTry` is mover win% after the tried move, obtained by `engine.analyze` of the resulting position at the review limit). UI: "Retry" button steps through `retryTargets`, shows the position before the mistake, lets the player move (legal moves only), shows ✔/✘, with **Gợi ý** (arrow from best move's origin square only), **Xem đáp án** (full best-move arrow) and **Bỏ qua**. **Explore** toggle lets the user play any moves from the current position; the engine runs `analyze` repeatedly with the Explore MultiPV and shows lines (score, SAN of pv) in a side panel; stopped on leaving Explore.

- [ ] **Step 1: Write tests:** `retryTargets` on a fixture result returns only the player's bad plies in order, `playerColor:'b'` returns black's; `judgeRetry({winBefore:60,winAfterTry:58,thresholds:{good:0.05}})` → `correct`; `winAfterTry:40` → `wrong`; boundary 0.05 → `correct`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement helpers and UI wiring (reuse board `movable`).
- [ ] **Step 4:** Run → PASS. Manual: retry two mistakes (one correct, one wrong), use Gợi ý and Xem đáp án, toggle Explore, play 3 moves, see lines update, leave Explore and see the review position restored.

### Task 14b: Game history by username

**Files:**
- Create: `extension/lib/history.js`; Modify: `extension/review.html`, `extension/review.css`, `extension/review.js`
- Test: `test/history.test.js`, `test/fixtures/archive-sample.json` (shared with Task 15)

**Interfaces:**
- Produces: `summarizeGame(game: ArchiveGame, username: string): {id:string, kind:'live'|'daily', url:string, endTime:number, color:'w'|'b', opponent:string, opponentRating:number, result:'win'|'loss'|'draw', timeClass:string, timeControl:string, rated:boolean, pgn:string}` (username compared case-insensitively; result from the user's side: `win` if the user's `result` is `"win"`, `draw` for any of `agreed stalemate repetition insufficient timevsinsufficient 50move`, else `loss`); `fetchRecentGames(username: string, fetchJson: (url:string)=>Promise<any>, monthsBack: number): Promise<Summary[]>` (reads `https://api.chess.com/pub/player/<lowercased username>/games/archives`, takes the newest `monthsBack` archive URLs, fetches each, returns summaries newest first; a 404 on the archive list rejects with `Error('Không tìm thấy người dùng')`; a failing month is skipped).
- UI: "Lịch sử" tab on the review page with a username box (saved in `chrome.storage.local` key `username`), a table (date, opponent + rating, colour, result badge, time control) and a "Load more months" button; clicking a row loads that game's PGN into the review. A new `username` preset value of `odin_qdai` is **not** hard-coded; the user types it.

- [ ] **Step 1: Write tests** against the fixture: `summarizeGame` for a game where the user is black and `black.result==='win'` → `{color:'b', result:'win', opponent:<white username>}`; username case-insensitive; draw result codes map to `draw`; `fetchRecentGames` with a fake `fetchJson` serving an archives list of 4 months and `monthsBack:2` calls only the 2 newest month URLs and returns games sorted by `endTime` descending; archives 404 → rejects `Không tìm thấy người dùng`; one month throwing is skipped.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and wire the UI.
- [ ] **Step 4:** Run → PASS. Manual: enter the real username, confirm the list shows recent games and one opens in the review.

### Task 15: chess.com game fetching and the Review button

**Files:**
- Create: `extension/lib/chesscom.js`, `extension/content.js`, `extension/background.js`
- Test: `test/chesscom.test.js` (reuses `test/fixtures/archive-sample.json`; the stored username from Task 14b is used first to pick the archive to search)

**Interfaces:**
- Produces: `parseGameUrl(url: string): {kind:'live'|'daily', id:string} | null` (matches `/game/live/<id>`, `/game/daily/<id>`, `/analysis/game/live/<id>`, `/analysis/game/daily/<id>`; ignores query/hash); `findGameInArchive(archive: {games:{url:string,pgn?:string}[]}, game:{kind,id}): string | null` (returns the PGN of the entry whose `url` ends with `/game/<kind>/<id>`); `monthsToTry(now: Date, n: number): {year:number,month:string}[]` (current month backwards, zero-padded months, crossing a year boundary); `domMoves(doc: Document): string[] | null` fallback reading SAN from the move list (selector decided against a real page during the manual check). `content.js` finds the two player names on the page, decides the game is finished (result banner or move-list result token present; otherwise injects nothing), injects a "Review (Stockfish)" button, on click gets the PGN (archive API for the last 3 months for each player → DOM fallback → open the review page with the paste box focused), stores `{pgn}` under `chrome.storage.session.pendingGame`, and messages `background.js`, which opens `review.html` in a new tab.

- [ ] **Step 1: Write tests:** `parseGameUrl('https://www.chess.com/game/live/123456?username=x#a')` → `{kind:'live',id:'123456'}`; `/analysis/game/daily/42` → `{kind:'daily',id:'42'}`; `/home` → `null`; `findGameInArchive` returns the PGN for the matching fixture entry, `null` for an unknown id; `monthsToTry(new Date('2026-01-15'), 3)` → `[2026-01, 2025-12, 2025-11]` with string months `'01','12','11'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Also set `content_scripts` `run_at: document_idle` and make the button re-injection idempotent for chess.com's SPA navigation (observe URL changes).
- [ ] **Step 4:** Run → PASS. Manual (needs the user's logged-in or public finished game URL): open it, confirm the button appears only on a finished game and never during a live one, click, confirm the review loads; if archive and DOM both fail confirm the paste fallback appears with an explanatory message.

### Task 16: Review cache

**Files:**
- Create: `extension/lib/cache.js`; Modify: `extension/review.js`
- Test: `test/cache.test.js`

**Interfaces:**
- Consumes: `paramsHash` (10).
- Produces: `cacheKey(pgn: string, params: object): string` (normalised-whitespace PGN hash + `paramsHash`); `createCache(store: {get(k):Promise<any>, set(k,v):Promise<void>, delete(k):Promise<void>, keys():Promise<string[]>}, limit: number): {get(key): Promise<ReviewResult|undefined>, put(key, result): Promise<void>}` (evicts the oldest entry beyond `limit`, default 20); `idbStore(): store` (IndexedDB wrapper, not unit-tested). `review.js` checks the cache before analysing and shows a "đã lưu" note.

- [ ] **Step 1: Write tests** with an in-memory `store`: put/get round trip; 21st put evicts the first; same PGN with extra whitespace/newlines → same key; changed `limit.value` → different key.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement and wire into `review.js` (cache hit skips the engine).
- [ ] **Step 4:** Run → PASS.

### Task 17: End-to-end verification and README

**Files:**
- Create: `README.md` (install: `bash host/install.sh`, load unpacked, where the ID comes from, how to change the engine path in `host/config.json`, limitations from spec §2)

- [ ] **Step 1:** Run `npm test` → all PASS; paste the summary line.
- [ ] **Step 2:** Run `bash host/install.sh`; load `extension/` unpacked in Chrome; confirm the review page connects (options list shows 19 UCI options including `Threads`, `Hash`, `MultiPV` handled in Phân tích, no `Debug Log File`).
- [ ] **Step 3:** Review a pasted 40-move PGN at Balanced preset; confirm labels, accuracy for both sides, graph, key moments, Coach, Retry, Explore, opening name.
- [ ] **Step 4:** Stop the host mid-run (kill the engine process) and confirm an error is shown, the Cancel/new-run flow works afterwards; rename the host manifest and confirm the install hint appears; restore it.
- [ ] **Step 5:** Review one real finished chess.com game via the button; note in the final report anything that did not work on the real page (selectors, archive lookup) rather than claiming it works.
