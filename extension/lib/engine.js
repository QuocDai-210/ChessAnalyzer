import { parseOption, parseInfo, parseBestmove } from './uci-parse.js';

const HINT = 'Không kết nối được engine. Chạy `bash host/install.sh` rồi tải lại extension.';

export class Engine {
  constructor(transport) {
    this.t = transport;
    this.handler = null; // { line(l), fail(err) } for the single in-flight operation
    this.dead = null;
    transport.onMessage((m) => {
      if (m.t === 'line') this.handler?.line(m.line);
      else if (m.t === 'error' || m.t === 'exit') {
        this.dead = m.t === 'error' ? `Engine lỗi: ${m.message}` : `Engine đã thoát (code ${m.code})`;
        this.handler?.fail(new Error(`${this.dead}. ${HINT}`));
      }
    });
  }

  _cmd(line) { this.t.send({ t: 'cmd', line }); }

  _run(start, onLine, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (this.dead) return reject(new Error(`${this.dead}. ${HINT}`));
      let timer;
      const done = (fn, v) => { clearTimeout(timer); this.handler = null; fn(v); };
      this.handler = { line: (l) => onLine(l, (v) => done(resolve, v)), fail: (e) => done(reject, e) };
      if (timeoutMs) timer = setTimeout(() => done(reject, new Error(`Engine không trả lời. ${HINT}`)), timeoutMs);
      start();
    });
  }

  init() {
    const options = [];
    return this._run(() => this._cmd('uci'), (l, finish) => {
      const o = parseOption(l);
      if (o) options.push(o);
      else if (l === 'uciok') finish(options);
    }, 5000);
  }

  setOption(name, value) {
    this._cmd(value === null ? `setoption name ${name}` : `setoption name ${name} value ${value}`);
  }

  newGame() {
    return this._run(() => { this._cmd('ucinewgame'); this._cmd('isready'); },
      (l, finish) => { if (l === 'readyok') finish(); }, 5000);
  }

  stop() { this._cmd('stop'); }

  analyze(fen, limit, multipv, onInfo) {
    if (this.handler) return Promise.reject(new Error('analyze already running'));
    const byPv = new Map();
    return this._run(() => {
      this.setOption('MultiPV', multipv);
      this._cmd(`position fen ${fen}`);
      this._cmd(`go ${limit.kind} ${limit.value}`);
    }, (l, finish) => {
      const info = parseInfo(l);
      if (info) { byPv.set(info.multipv, info); onInfo?.(info); return; }
      const bm = parseBestmove(l);
      if (bm) finish({ lines: [...byPv.values()].sort((a, b) => a.multipv - b.multipv), best: bm.best });
    });
  }
}

export function connectNativeTransport() {
  const port = chrome.runtime.connectNative('com.chessreview.stockfish');
  let cb = () => {};
  port.onMessage.addListener((m) => cb(m));
  port.onDisconnect.addListener(() => cb({ t: 'error', message: chrome.runtime.lastError?.message || 'host disconnected' }));
  return { send: (m) => port.postMessage(m), onMessage: (f) => { cb = f; }, close: () => port.disconnect() };
}
