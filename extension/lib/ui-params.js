import { PRESETS } from './params.js';
import { esc } from './html.js';

export function fieldFor(o) {
  switch (o.type) {
    case 'spin': return { kind: 'number', name: o.name, min: o.min, max: o.max, value: o.default };
    case 'check': return { kind: 'toggle', name: o.name, value: o.default };
    case 'button': return { kind: 'button', name: o.name };
    case 'combo': return { kind: 'select', name: o.name, value: o.default, options: o.vars };
    default: return { kind: 'text', name: o.name, value: o.default ?? '' };
  }
}

export const getPath = (obj, path) => path.split('.').reduce((a, k) => a?.[k], obj);
export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((a, k) => (a[k] ??= {}), obj);
  parent[last] = value;
}


// [path, label, kind, extra]. CORE is what directly changes move quality; ADVANCED sits behind a toggle.
const CORE = [
  ['review.limit.kind', 'Giới hạn mỗi vị trí', 'select', { options: ['depth', 'movetime', 'nodes'] }],
  ['review.limit.value', 'Giá trị (depth / ms / nodes)', 'number', { min: 1 }],
  ['review.multipv', 'MultiPV khi review', 'number', { min: 1, max: 256 }],
];
const CORE_THRESHOLDS = [
  ['review.classify.thresholds.excellent', 'Excellent ≤', 'number', { step: 0.01, min: 0 }],
  ['review.classify.thresholds.good', 'Good ≤', 'number', { step: 0.01, min: 0 }],
  ['review.classify.thresholds.inaccuracy', 'Inaccuracy ≤', 'number', { step: 0.01, min: 0 }],
  ['review.classify.thresholds.mistake', 'Mistake ≤ (trên là Blunder)', 'number', { step: 0.01, min: 0 }],
];
const ADVANCED = [
  ['Phân tích', [['review.exploreMultipv', 'MultiPV khi Explore', 'number', { min: 1, max: 256 }]]],
  ['Phân loại nâng cao', [
    ['review.classify.missMinLoss', 'Miss: mất tối thiểu', 'number', { step: 0.01, min: 0 }],
    ['review.classify.greatEnabled', 'Bật Great', 'toggle'],
    ['review.classify.greatGap', 'Great: chênh nước thứ 2 ≥', 'number', { step: 0.01, min: 0 }],
    ['review.classify.brilliantEnabled', 'Bật Brilliant', 'toggle'],
    ['review.classify.brilliantMaxWinAfter', 'Brilliant: win% sau nước tối đa', 'number', { min: 50, max: 100 }],
    ['review.classify.bookEnabled', 'Bật Book', 'toggle'],
    ['review.classify.bookMaxPly', 'Book: ply tối đa', 'number', { min: 0, max: 200 }],
  ]],
  ['Điểm số', [
    ['review.classify.source', 'Nguồn win%', 'select', { options: ['logistic', 'wdl'] }],
    ['review.classify.k', 'Hệ số logistic k', 'number', { step: 0.0001, min: 0.0001 }],
    ['review.classify.accuracyFactor', 'Hệ số accuracy', 'number', { step: 0.001, min: 0.001 }],
  ]],
];

const input = (path, kind, value, extra = {}) => {
  const a = `data-path="${esc(path)}" data-kind="${kind}"`;
  if (kind === 'toggle') return `<input type="checkbox" ${a} ${value ? 'checked' : ''}>`;
  if (kind === 'select') return `<select ${a}>${extra.options.map((o) => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (kind === 'number') return `<input type="number" ${a} value="${esc(value)}" ${['min', 'max', 'step'].filter((k) => extra[k] !== undefined).map((k) => `${k}="${extra[k]}"`).join(' ')}>`;
  return `<input type="text" ${a} value="${esc(value ?? '')}">`;
};

// Hidden because it writes arbitrary files / MultiPV is set in the "Phân tích" section.
const HIDDEN_UCI = new Set(['debug log file', 'multipv']);
const CORE_UCI = ['threads', 'hash', 'skill level'];

export function splitUci(options) {
  const shown = options.filter((o) => !HIDDEN_UCI.has(o.name.toLowerCase()));
  const core = CORE_UCI.map((n) => shown.find((o) => o.name.toLowerCase() === n)).filter(Boolean);
  return { core, rest: shown.filter((o) => !core.includes(o)) };
}

export function mountParamsPanel(el, { options, params, onChange, onButton, onRerun }) {
  const { core, rest: restUci } = splitUci(options);
  const uciRows = (list) => list.map((o) => {
    const f = fieldFor(o);
    if (f.kind === 'button') return `<label>${esc(o.name)} <button data-button="${esc(o.name)}">Chạy</button></label>`;
    return `<label>${esc(o.name)} ${input(`uci.${o.name}`, f.kind, params.uci[o.name] ?? f.value, f)}</label>`;
  }).join('');
  const rows = (fields) => fields.map(([path, label, kind, extra]) =>
    `<label>${esc(label)} ${input(path, kind, getPath(params, path), extra)}</label>`).join('');

  el.innerHTML = `<div class="presets"><button data-preset="fast">Fast</button><button data-preset="balanced">Balanced</button><button data-preset="deep">Deep</button></div>
    <p class="warn" id="p-warn" hidden>Engine bị giảm sức mạnh, kết quả review kém chính xác.</p>
    <h3>Engine</h3>${rows(CORE)}${uciRows(core)}
    <h3>Ngưỡng phân loại (mất expected points)</h3>${rows(CORE_THRESHOLDS)}
    <details class="adv"><summary>Nâng cao</summary>
      <h3>Engine UCI khác</h3>${uciRows(restUci)}
      ${ADVANCED.map(([t, fs]) => `<h3>${esc(t)}</h3>${rows(fs)}`).join('')}
    </details>
    <p><button id="p-rerun" class="primary">Phân tích lại</button></p>`;

  const warn = () => {
    el.querySelector('#p-warn').hidden = !(params.uci.UCI_LimitStrength === true || params.uci['Skill Level'] < 20);
  };
  warn();

  el.onchange = (e) => {
    const t = e.target;
    if (!t.dataset?.path) return;
    const v = t.dataset.kind === 'toggle' ? t.checked : t.dataset.kind === 'number' ? Number(t.value) : t.value;
    if (t.dataset.kind === 'number') {
      // not checkValidity(): it also rejects values finer than `step`
      if (t.value === '' || t.validity.rangeUnderflow || t.validity.rangeOverflow) { t.value = t.defaultValue; return; }
      t.defaultValue = t.value;
    }
    setPath(params, t.dataset.path, v);
    warn(); onChange(params);
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.button) onButton(b.dataset.button);
    else if (b.dataset.preset) {
      const p = structuredClone(PRESETS[b.dataset.preset]);
      params.review = p.review; params.uci = p.uci;
      mountParamsPanel(el, { options, params, onChange, onButton, onRerun });
      onChange(params);
    } else if (b.id === 'p-rerun') onRerun();
  };
}
