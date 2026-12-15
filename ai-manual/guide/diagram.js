'use strict';

// 各主题只提供行、节点及有向边。排版后按实际方格位置绘线，缩放与换行时重新测量。
const diagrams = {};
const diagramTitle = (node) => node.title || catalog[node.path].title;
const diagramNodes = (graph) => graph.rows.flat();
const places = (path) =>
  Object.entries(diagrams).flatMap(([id, graph]) =>
    diagramNodes(graph)
      .filter((n) => n.path === path)
      .map((node) => ({ id, graph, node })),
  );
const diagramUrl = (id, node) => '#flow/' + id + (node ? '/' + node.id : '');

let drawingObserver;
function drawDiagram(board, id, selected, overview = false) {
  const graph = diagrams[id];
  board.className = 'drawing' + (graph.edges.some((e) => e.type === 'back') ? ' with-return' : '');
  const key = 'arrow-' + id;
  const bands = graph.rows
    .map((nodes, i) => {
      const labelled = graph.edges.some(
        (e) =>
          e.label &&
          e.type !== 'back' &&
          nodes.some((n) => [e.from, e.to].includes(n.id)) &&
          graph.rows[i + 1]?.some((n) => [e.to, e.from].includes(n.id)),
      );
      const cells = nodes
        .map((n) => {
          const href = overview ? '#read/' + n.path : diagramUrl(id, n);
          const dir = n.path && (!n.title || !parent(n.path)) ? '<code>' + shortPath(n.path) + '</code>' : '';
          const mark = n.id === selected ? ' marked' : overview && n.id === 'docs' ? ' hub' : '';
          return `<div class="slot"><a class="node diagram-node${mark}" data-id="${n.id}" href="${href}"><b>${diagramTitle(n)}</b>${dir}</a></div>`;
        })
        .join('');
      return `<div class="band${labelled ? ' labelled' : ''}" data-count="${nodes.length}">${cells}</div>`;
    })
    .join('');
  board.innerHTML = `<svg class="wires"><defs><marker id="${key}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9"/></marker></defs><g></g></svg>${bands}`;
  const group = board.querySelector('g');
  const items = graph.edges.map((edge) => {
    const wire = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    wire.setAttribute('class', edge.type || '');
    wire.setAttribute('marker-end', 'url(#' + key + ')');
    if (edge.type === 'both') wire.setAttribute('marker-start', 'url(#' + key + ')');
    group.append(wire);
    let tag;
    if (edge.label) {
      tag = document.createElement('span');
      tag.className = 'wire-label' + (edge.type === 'back' ? ' return-label' : '');
      tag.textContent = edge.label;
      board.append(tag);
    }
    return { edge, wire, tag };
  });
  function layout() {
    const rect = board.getBoundingClientRect();
    const boxes = {};
    for (const el of board.querySelectorAll('.diagram-node')) {
      const r = el.getBoundingClientRect();
      boxes[el.dataset.id] = {
        x: r.x - rect.x + r.width / 2,
        y: r.y - rect.y + r.height / 2,
        left: r.left - rect.x,
        top: r.top - rect.top,
        bottom: r.bottom - rect.top,
        width: r.width,
        count: Number(el.closest('.band').dataset.count),
      };
    }
    for (const { edge, wire, tag } of items) {
      const a = boxes[edge.from],
        b = boxes[edge.to];
      let d, lx, ly;
      if (edge.type === 'back') {
        // 回路从主流程左侧绕行，不穿过中间节点。
        lx = parseFloat(getComputedStyle(board).paddingLeft) / 2;
        ly = (a.y + b.y) / 2;
        d = `M${a.left - 2} ${a.y} H${lx + 9} Q${lx} ${a.y} ${lx} ${a.y - 9} V${b.y + 9} Q${lx} ${b.y} ${lx + 9} ${b.y} H${b.left - 4}`;
      } else {
        const down = a.y < b.y;
        const y1 = down ? a.bottom + 2 : a.top - 2,
          y2 = down ? b.top - 4 : b.bottom + 4;
        const delta = b.x - a.x;
        const x1 = a.x + (a.count < b.count ? Math.sign(delta) * Math.min(Math.abs(delta), a.width * 0.32) : 0);
        const x2 = b.x - (b.count < a.count ? Math.sign(delta) * Math.min(Math.abs(delta), b.width * 0.32) : 0);
        const straight = Math.abs(x1 - x2) < 1;
        const labelStart = a.count > b.count;
        const bend = y1 + (y2 - y1) * (edge.label ? (labelStart ? 0.67 : 0.33) : 0.5);
        const r = Math.min(8, Math.abs(x2 - x1) / 2, Math.abs(bend - y1), Math.abs(y2 - bend));
        const dx = Math.sign(x2 - x1) * r,
          dy = Math.sign(y2 - y1) * r;
        d = straight
          ? `M${x1} ${y1}L${x2} ${y2}`
          : `M${x1} ${y1}V${bend - dy} Q${x1} ${bend} ${x1 + dx} ${bend} H${x2 - dx} Q${x2} ${bend} ${x2} ${bend + dy} V${y2}`;
        lx = labelStart ? x1 : x2;
        ly = straight ? (y1 + y2) / 2 : labelStart ? (y1 + bend) / 2 : (bend + y2) / 2;
      }
      wire.setAttribute('d', d);
      if (tag) {
        tag.style.left = lx + 'px';
        tag.style.top = ly + 'px';
      }
    }
  }
  layout();
  drawingObserver = new ResizeObserver(layout);
  drawingObserver.observe(board);
  for (const node of board.querySelectorAll('.diagram-node')) drawingObserver.observe(node);
}
