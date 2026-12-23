export function graphPoints(graph, width, height) {
  const n = graph.length;
  return graph.map((win, i) => ({ x: n > 1 ? (i * width) / (n - 1) : 0, y: height * (1 - win / 100) }));
}

const W = 600, H = 100;

// Draws white's win% over the game as an SVG area chart. onPick(ply) on click.
export function renderGraph(svg, graph, current, onPick) {
  const pts = graphPoints(graph, W, H);
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const cx = pts[current]?.x ?? 0;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.innerHTML = `<rect width="${W}" height="${H}" fill="#3a3733"/>
    <polygon points="0,${H} ${line} ${W},${H}" fill="#f2f2f2"/>
    <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#888" stroke-dasharray="4 4" stroke-width="1"/>
    <line x1="${cx}" y1="0" x2="${cx}" y2="${H}" stroke="#f5a623" stroke-width="2"/>`;
  svg.onclick = (e) => {
    const r = svg.getBoundingClientRect();
    onPick(Math.round(((e.clientX - r.left) / r.width) * (graph.length - 1)));
  };
}
