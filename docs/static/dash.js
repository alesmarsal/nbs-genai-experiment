/* Shared chart and table helpers. The pages hold data (payload P) and layout only;
   nothing here estimates anything — it draws numbers the pipeline already computed. */
window.D = (function () {
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const renderers = [];

  function colors() {
    return { ai: css('--series-1'), ctrl: css('--series-2'), third: css('--series-3'), fourth: css('--series-4'),
             ink: css('--text-primary'), ink2: css('--text-secondary'), grid: css('--grid'),
             axis: css('--axis'), surface: css('--surface-1'), warn: css('--warning') };
  }
  function rgba(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function merge(a, b) {
    for (const k in b) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]);
      else a[k] = b[k];
    }
    return a;
  }
  function axis(extra) {
    const c = colors();
    return merge({ gridcolor: c.grid, gridwidth: 1, linecolor: c.axis, linewidth: 1, showline: true,
                   zeroline: false, zerolinecolor: c.axis, zerolinewidth: 1, ticks: '',
                   tickfont: { color: c.ink2, size: 11 }, title: { font: { color: c.ink2, size: 12 }, standoff: 8 },
                   automargin: true, fixedrange: true }, extra || {});
  }
  function layout(extra) {
    const c = colors();
    return merge({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
                   font: { family: FONT, size: 12, color: c.ink2 }, margin: { l: 56, r: 18, t: 34, b: 46 },
                   legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom', font: { color: c.ink2, size: 12 } },
                   hoverlabel: { bgcolor: c.surface, bordercolor: c.axis, font: { family: FONT, color: c.ink, size: 12 } },
                   barcornerradius: 4, bargap: 0.4, bargroupgap: 0.15, showlegend: true,
                   xaxis: axis(), yaxis: axis() }, extra || {});
  }
  function plot(id, traces, lay) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el || el.offsetParent === null) return;          // hidden tab: drawn when shown
    Plotly.react(el, traces, lay, { displayModeBar: false, responsive: true });
  }
  /* rows x cols small multiples with independent axes; returns the axis names of cell i */
  function cell(i) { const s = i === 0 ? '' : String(i + 1); return { x: 'x' + s, y: 'y' + s, xa: 'xaxis' + s, ya: 'yaxis' + s }; }
  function title(i, text, extra) {
    const c = colors(), a = cell(i);
    return merge({ xref: a.x + ' domain', yref: a.y + ' domain', x: 0, y: 1.0, yanchor: 'bottom', xanchor: 'left',
                   text: text, showarrow: false, font: { size: 11.5, color: c.ink }, align: 'left' }, extra || {});
  }

  /* ---------- formatting ---------- */
  const isNum = x => x !== null && x !== undefined && !Number.isNaN(x);
  function f(x, nd) { return isNum(x) ? Number(x).toFixed(nd === undefined ? 2 : nd) : '—'; }
  function s(x, nd) {
    if (!isNum(x)) return '—';
    const t = Math.abs(x).toFixed(nd === undefined ? 2 : nd);
    return (Number(t) === 0 ? '' : (x > 0 ? '+' : '−')) + t;
  }
  function pct(x, nd) { return isNum(x) ? (100 * x).toFixed(nd || 0) + '%' : '—'; }
  function ci(lo, hi, nd) { return isNum(lo) && isNum(hi) ? '[' + s(lo, nd) + ', ' + s(hi, nd) + ']' : '—'; }
  function p(x) { return !isNum(x) ? '—' : (x < 0.001 ? '<.001' : Number(x).toFixed(3).replace(/^0/, '')); }
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  /* cols: [{k, label, num, fmt(row)}]; rows: objects; rowClass(row) optional */
  function table(id, cols, rows, rowClass) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return;
    let h = '<div class="tblwrap"><table class="tbl"><thead><tr>';
    cols.forEach(c => { h += `<th class="${c.num ? 'num' : ''}"${c.w ? ` style="min-width:${c.w}px"` : ''}>${esc(c.label)}</th>`; });
    h += '</tr></thead><tbody>';
    rows.forEach(r => {
      h += `<tr class="${rowClass ? (rowClass(r) || '') : ''}">`;
      cols.forEach(c => {
        const v = c.fmt ? c.fmt(r) : r[c.k];
        h += `<td class="${c.num ? 'num' : ''}">${c.html ? v : esc(v === null || v === undefined ? '—' : v)}</td>`;
      });
      h += '</tr>';
    });
    el.innerHTML = h + '</tbody></table></div>';
  }

  /* ---------- tabs ("Alternatives") ---------- */
  function initTabs() {
    document.querySelectorAll('[data-tabs]').forEach(bar => {
      const g = bar.getAttribute('data-tabs');
      bar.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
        bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
        document.querySelectorAll(`[data-pane^="${g}:"]`).forEach(pn =>
          pn.classList.toggle('on', pn.getAttribute('data-pane') === g + ':' + btn.getAttribute('data-tab')));
        renderAll();
      }));
    });
  }
  function onRender(fn) { renderers.push(fn); }
  function renderAll() { renderers.forEach(fn => { try { fn(); } catch (e) { console.error('[dash] render failed', e); } }); }
  function start() {
    initTabs();
    renderAll();
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderAll);
    console.log('[dash] rendered', renderers.length, 'views');
  }

  /* ---------- shared chart builders ---------- */
  /* forest: rows [{label, v, lo, hi}] -> horizontal dots with intervals */
  function forest(id, rows, o) {
    const c = colors(); o = o || {};
    const y = rows.map(r => r.label);
    const tr = [{ type: 'scatter', mode: 'markers', x: rows.map(r => r.v), y: y, name: o.name || 'Estimate',
                  marker: { color: o.color || c.ai, size: 9, line: { color: c.surface, width: 2 } },
                  error_x: { type: 'data', symmetric: false, array: rows.map(r => isNum(r.hi) ? r.hi - r.v : 0),
                             arrayminus: rows.map(r => isNum(r.lo) ? r.v - r.lo : 0), color: o.color || c.ai, thickness: 2, width: 0 },
                  customdata: rows.map(r => [s(r.v, o.nd), ci(r.lo, r.hi, o.nd), r.extra || '']),
                  hovertemplate: '<b>%{y}</b><br>%{customdata[0]} %{customdata[1]}<br>%{customdata[2]}<extra></extra>' }];
    plot(id, tr, layout({ showlegend: false, height: Math.max(220, 34 * rows.length + 90),
      margin: { l: 10, r: 24, t: 14, b: 46 },
      xaxis: axis({ title: { text: o.xtitle || '' }, zeroline: true, zerolinecolor: c.axis }),
      yaxis: axis({ autorange: 'reversed', showgrid: false, showline: false, tickfont: { color: c.ink, size: 12 } }) }));
  }
  /* ecdfGrid: 2 x 7 small multiples, row = task set, column = category */
  function ecdfGrid(id, ecdf, tasks, labels) {
    const c = colors(), tr = [], lay = layout({ grid: { rows: 2, columns: 7, pattern: 'independent', xgap: 0.14, ygap: 0.42 },
      height: 430, margin: { l: 34, r: 10, t: 40, b: 36 }, annotations: [], showlegend: false });
    tasks.forEach((t, i) => {
      const a = cell(i), e = ecdf[t];
      [['control', c.ctrl], ['AI', c.ai]].forEach(([arm, col]) => {
        if (!e || !e[arm]) return;
        tr.push({ type: 'scatter', mode: 'lines', x: [0].concat(e[arm][0]), y: [0].concat(e[arm][1]), xaxis: a.x, yaxis: a.y,
                  line: { shape: 'hv', color: col, width: 2 }, name: arm === 'AI' ? 'AI' : 'Control',
                  hovertemplate: (arm === 'AI' ? 'AI' : 'Control') + ': %{y:.0%} at or below %{x}<extra>' + t + '</extra>' });
      });
      lay[a.xa] = axis({ range: [-0.3, 10.3], dtick: 5, tickfont: { size: 10, color: c.ink2 } });
      lay[a.ya] = axis({ range: [0, 1.02], tickformat: '.0%', dtick: 0.5, showticklabels: i % 7 === 0, tickfont: { size: 10, color: c.ink2 } });
      lay.annotations.push(title(i, '<b>' + t + '</b> ' + (labels ? labels[t] : '')));
    });
    plot(id, tr, lay);
  }

  return { colors, rgba, axis, layout, plot, cell, title, f, s, pct, ci, p, esc, table, onRender, renderAll, start,
           forest, ecdfGrid, isNum, merge };
})();
