# SDD ledger — plan: /home/quocdai210/chess/docs/superpowers/plans/2026-12-10-chess-review-extension.md
Ruling: project is not a git repo — no worktree/commits/task-start scripts; ledger kept here, per-task verification = npm test — cost if wrong: none beyond no rollback.
Ruling: executing inline without a separate TDD skill read; the plan's steps are already RED→GREEN and I follow them — cost: none.
Ruling: Task 14b (history by username) added at user's request; user's chess.com username is typed in UI, not hard-coded.
Pre-flight: shared interfaces checked (Engine↔uci-parse, classify↔score, analyzer↔classify/special/openings, params↔classify) — no conflicts found.
Task 1: complete (tests: npm test → 2/2 pass; vendor chess.js at extension/vendor/chess.js, chessground in extension/vendor/chessground/; ext id hpihonfpekjfimkgmoiplehoncckkkfg)
Task 2: complete (tests: node --test test/uci-parse.test.js → 8/8 pass)
Task 3: complete (tests: npm test → 16/16 pass incl. real-binary host integration; host registered in ~/.config/google-chrome/NativeMessagingHosts)
Task 4: complete (tests: node --test test/engine.test.js → 8/8 pass)
Task 5: complete (tests: node --test test/score.test.js → 6/6 pass)
Task 6: complete (tests: node --test test/classify.test.js → 9/9 pass)
Task 7: complete (tests: node --test test/special.test.js → 4/4 pass; isBrilliant signature (m, base, fenBefore, opts) uses m.playedUci)
Task 8: complete (tests: node --test test/openings.test.js → 3/3 pass; openings.json 3865 positions)
Task 9: complete (tests: npm test → 53/53 pass; analyzer.test.js 7/7. Note: fool's mate is in openings book, test disables book)
Task 10: complete (tests: node --test test/params.test.js → 5/5 pass; params also has review.exploreMultipv=3)
Task 11: code complete (npm test 60/60, graphPoints tested); manual Chrome check via scripts/e2e.mjs follows
Task 11: complete (npm test 60/60; real Chrome e2e via scripts/e2e.mjs: pasted Opera game analysed through host+Stockfish, labels/summary/graph/move list rendered, no JS errors; screenshot checked). Ruling: e2e driver uses CDP Extensions.loadUnpacked (Chrome 157 ignores --load-extension); background.js/content.js stubs created early so the extension loads.
Task 12: complete (npm test 62/62; Chrome e2e: panel shows all UCI options except hidden MultiPV/Debug Log File, edits persisted to storage, Skill Level<20 warning shown). Ruling: applyUci forces UCI_ShowWDL=true when source=wdl.
Task 13: complete (coach.test.js 6/6; npm test all pass). Ruling: analyzer moves now carry bestScore (best line score before the move) for mate text.
Task 14: complete (retry.test.js 2/2, npm test 70/70; Chrome e2e: Retry wrong→✘, best→✔, hint/solution, Explore lines + move + back, mode exits on navigation, no JS errors). Ruling: chessground must be created interactive (viewOnly:false) else it never binds input; moves blocked via movable.color undefined.
Task 14b: complete (history.test.js 3/3, npm test 73/73; Chrome e2e with stubbed API: list, open game, board flipped for Black user, coach text; real chess.com API returned HTTP 403 to headless Chrome — NOT verified live, user must check in real Chrome; I declined to spoof a browser User-Agent to get around it)
Task 15: complete (chesscom.test.js 3/3, npm test 76/76; Chrome e2e: background find-game returns null safely, open-review opens tab and runs pending PGN, pending cleared). Rulings: (1) no DOM scraping fallback — a hit in the user's public monthly archive is what proves a game is finished, so the button never appears on live games and no unverifiable selectors; (2) lookup uses the username saved in the History tab (viewing someone else's game: no button); (3) NOT verified on the real chess.com page.
Task 16: complete (cache.test.js 3/3, npm test 79/79)
Task 17: complete (README.md written; npm test all green; Chrome e2e covers cache hit, host missing + recovery, cancel + rerun, engine killed mid-run + recovery). Self-review fix: untrusted text escaped in innerHTML (lib/html.js, html.test.js RED→GREEN). Final review: self-review (no subagent tool use without user request).
--- Change request 2026-12-10: single minimal page + auto notification after game end (poll archive every 30s via chrome.alarms); remove content script/chesscom.js; tabs removed; params/games in <details>.
Change request done: single page (details blocks), poll+notification+autoOpen, content script/chesscom.js removed, manifest perms alarms+notifications. npm test 79/79; e2e: alarm registered, username/autoOpen persisted, pending game picked up while page open, params drawer, SW notification create OK, poll tick no errors. Not verified: real notification click in desktop Chrome; real API poll (403 in headless).
Change request done: move badge on destination square (markPos + overlay), chess.com-style dark UI (board+evalbar+player bars left; coach/accuracy/count table/graph/moves/controls in right panel; green board). npm test 81/81; e2e t19 screenshot checked, no JS errors. Not verified: other viewport sizes (<860px layout), Retry/Explore visuals after restyle.
