// Indicator toolbox for companion.html. Every indicator is worked out from the candles on the chart.
// run(c) gets CLOSED candles only and returns { lines, hist, marks, levels, read }.
const TB = (() => {
  const UP = '#5BE3A4', DN = '#FF6B6B', GOLD = '#D4AF37', WHITE = '#EDEBE4', BLUE = '#6FA8FF', VIO = '#C58CFF';
  const sma = (v, n) => v.map((_, i) => i < n - 1 ? null : v.slice(i - n + 1, i + 1).reduce((a, b) => a + b, 0) / n);
  const ema = (v, n) => { const k = 2 / (n + 1), out = []; let e = null, s = 0; v.forEach((x, i) => { if (i < n) s += x; if (i === n - 1) e = s / n; else if (i >= n) e = x * k + e * (1 - k); out.push(e); }); return out; };
  const rma = (v, n) => { const out = []; let e = null, s = 0; v.forEach((x, i) => { if (i < n) s += x; if (i === n - 1) e = s / n; else if (i >= n) e = (e * (n - 1) + x) / n; out.push(e); }); return out; };
  const pts = (c, v) => c.map((x, i) => ({ epoch:x.epoch, value:v[i] })).filter(p => p.value != null);
  const line = (c, v, color, title, pane) => ({ data:pts(c, v), color, title, pane });
  const last = v => v[v.length - 1];
  const buy = (x, text) => ({ epoch:x.epoch, up:true, color:UP, text });
  const sell = (x, text) => ({ epoch:x.epoch, up:false, color:DN, text });
  const closes = c => c.map(x => x.close);
  const say = (dir, text) => ({ dir, text });
  const ago = (c, m) => { const n = c.length - 1 - c.findIndex(x => x.epoch === m.epoch); return n ? `${n} candle${n > 1 ? 's' : ''} ago` : 'on the last candle'; };
  const lastSignal = (c, marks, none) => { const m = last(marks); return m ? say(m.up ? 1 : -1, `${m.up ? 'Bullish' : 'Bearish'} ${ago(c, m)}`) : say(0, none); };
  // swing highs and lows with n candles on each side
  const swings = (c, n) => { const hi = [], lo = []; for (let i = n; i < c.length - n; i++) { let h = true, l = true; for (let j = i - n; j <= i + n; j++) { if (j === i) continue; if (c[j].high >= c[i].high) h = false; if (c[j].low <= c[i].low) l = false; } if (h) hi.push(i); if (l) lo.push(i); } return { hi, lo }; };
  // breaks of structure: a close beyond the latest confirmed swing
  const breaks = (c, n = 3) => { const s = swings(c, n), out = []; let h = null, l = null, trend = 0, hp = 0, lp = 0;
    for (let i = 0; i < c.length; i++) {
      while (hp < s.hi.length && s.hi[hp] + n < i) h = s.hi[hp++];
      while (lp < s.lo.length && s.lo[lp] + n < i) l = s.lo[lp++];
      if (h != null && c[i].close > c[h].high) { out.push({ i, dir:1, kind:trend < 0 ? 'CHoCH' : 'BOS' }); trend = 1; h = null; }
      else if (l != null && c[i].close < c[l].low) { out.push({ i, dir:-1, kind:trend > 0 ? 'CHoCH' : 'BOS' }); trend = -1; l = null; }
    }
    return out; };

  const emaPair = (a, b, onHigh) => c => {
    const v = closes(c), f = ema(onHigh ? c.map(x => x.high) : v, a), s = ema(onHigh ? c.map(x => x.high) : v, b), d = last(f) > last(s) ? 1 : -1;
    return { lines:[line(c, f, GOLD, `EMA ${a}`), line(c, s, BLUE, `EMA ${b}`)], read:last(s) == null ? say(0, 'Not enough candles') : say(d, `EMA ${a} is ${d > 0 ? 'above' : 'below'} EMA ${b}`) };
  };

  const LIST = [
    { id:'kim', group:'My toolbox', name:'Kim Box v5' },
    { id:'ema2150', group:'Trend', name:'EMA 21 / 50', run:emaPair(21, 50) },
    { id:'ema1020', group:'My toolbox', name:'EMA 10 / 20 on highs', run:emaPair(10, 20, true) },
    { id:'sma200', group:'Trend', name:'SMA 200', run:c => { const s = sma(closes(c), 200), v = last(s); return { lines:[line(c, s, VIO, 'SMA 200')], read:v == null ? say(0, 'Needs 200 candles') : say(last(c).close > v ? 1 : -1, `Price is ${last(c).close > v ? 'above' : 'below'} it`) }; } },
    { id:'bb', group:'Volatility', name:'Bollinger Bands 20, 2', run:c => {
      const v = closes(c), m = sma(v, 20), sd = v.map((_, i) => m[i] == null ? null : Math.sqrt(v.slice(i - 19, i + 1).reduce((a, x) => a + (x - m[i]) ** 2, 0) / 20));
      const u = m.map((x, i) => x == null ? null : x + 2 * sd[i]), l = m.map((x, i) => x == null ? null : x - 2 * sd[i]), p = last(v);
      return { lines:[line(c, u, '#7C86A8', 'Upper'), line(c, m, '#4A5070', 'Mid'), line(c, l, '#7C86A8', 'Lower')], read:p > last(u) ? say(0, 'Closed above the upper band (stretched)') : p < last(l) ? say(0, 'Closed below the lower band (stretched)') : say(p > last(m) ? 1 : -1, `In the ${p > last(m) ? 'upper' : 'lower'} half of the bands`) };
    } },
    { id:'rsi', group:'Momentum', name:'RSI 14', run:c => {
      const d = closes(c).map((x, i, a) => i ? x - a[i - 1] : 0), g = rma(d.map(x => Math.max(0, x)), 14), l = rma(d.map(x => Math.max(0, -x)), 14);
      const r = g.map((x, i) => x == null ? null : l[i] === 0 ? 100 : 100 - 100 / (1 + x / l[i])), v = last(r);
      return { lines:[{ ...line(c, r, VIO, 'RSI', 'rsi'), guides:[70, 50, 30] }], read:v == null ? say(0, 'Not enough candles') : say(v > 70 || v < 30 ? 0 : v > 50 ? 1 : -1, `${v.toFixed(0)}${v > 70 ? ', overbought' : v < 30 ? ', oversold' : v > 50 ? ', above 50' : ', below 50'}`) };
    } },
    { id:'macd', group:'Momentum', name:'MACD 12, 26, 9', run:c => {
      const v = closes(c), f = ema(v, 12), s = ema(v, 26), m = f.map((x, i) => s[i] == null ? null : x - s[i]);
      const sig = Array(25).fill(null).concat(ema(m.slice(25), 9)), h = m.map((x, i) => sig[i] == null ? null : x - sig[i]);
      return { lines:[line(c, m, BLUE, 'MACD', 'macd'), line(c, sig, GOLD, 'Signal', 'macd')], hist:{ pane:'macd', data:pts(c, h).map(p => ({ ...p, color:p.value >= 0 ? 'rgba(91,227,164,.55)' : 'rgba(255,107,107,.55)' })) }, read:last(h) == null ? say(0, 'Not enough candles') : say(last(h) > 0 ? 1 : -1, `MACD is ${last(h) > 0 ? 'above' : 'below'} its signal line`) };
    } },
    { id:'atr', group:'Volatility', name:'ATR 14', run:(c, px) => {
      const tr = c.map((x, i) => i ? Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)) : x.high - x.low), a = rma(tr, 14);
      return { lines:[line(c, a, WHITE, 'ATR', 'atr')], read:say(0, last(a) == null ? 'Not enough candles' : `Average candle range ${px(last(a))}`) };
    } },
    { id:'fractals', group:'My toolbox', name:'EMA 50 + Williams Fractals (5)', run:c => {
      const e = ema(closes(c), 50), s = swings(c, 5), up = last(c).close > last(e);
      const marks = s.hi.map(i => ({ epoch:c[i].epoch, up:false, color:DN, text:'' })).concat(s.lo.map(i => ({ epoch:c[i].epoch, up:true, color:UP, text:'' })));
      return { lines:[line(c, e, up ? UP : DN, 'EMA 50')], marks, read:say(up ? 1 : -1, `Price is ${up ? 'above' : 'below'} EMA 50`) };
    } },
    { id:'inside', group:'My toolbox', name:'Inside bar breakout', run:(c, px) => {
      const marks = []; let box = null, open = null;
      for (let i = 1; i < c.length; i++) {
        const m = c[i - 1], x = c[i];
        if (open && (x.close > open.high || x.close < open.low)) { marks.push(x.close > open.high ? buy(x, 'IB') : sell(x, 'IB')); open = null; }
        if (x.high < m.high && x.low > m.low) open = box = { high:m.high, low:m.low, size:x.high - x.low };
      }
      const levels = open ? [{ price:open.high, color:WHITE, title:'Mother high' }, { price:open.low, color:WHITE, title:'Mother low' }] : [];
      return { marks, levels, read:open ? say(0, `Waiting for a close outside ${px(open.low)} – ${px(open.high)}`) : lastSignal(c, marks, 'No inside bar yet') };
    } },
    { id:'sweep', group:'My toolbox', name:'Liquidity sweep + reclaim (Tom Camp)', run:c => {
      const marks = [];
      for (let i = 1; i < c.length; i++) { const p = c[i - 1], x = c[i]; if (x.low < p.low && x.close > p.open && x.close > x.open) marks.push(buy(x, 'Sweep')); else if (x.high > p.high && x.close < p.open && x.close < x.open) marks.push(sell(x, 'Sweep')); }
      return { marks, read:lastSignal(c, marks, 'No sweep found') };
    } },
    { id:'crt', group:'My toolbox', name:'Candle Range Theory (C1, C2)', run:c => {
      const marks = [];
      for (let i = 1; i < c.length; i++) { const a = c[i - 1], x = c[i]; if (x.close <= a.high && x.close >= a.low) { if (x.low < a.low && x.high <= a.high) marks.push(buy(x, 'CRT')); else if (x.high > a.high && x.low >= a.low) marks.push(sell(x, 'CRT')); } }
      return { marks, read:lastSignal(c, marks, 'No CRT found') };
    } },
    { id:'structure', group:'Smart money', name:'Market structure (BOS / CHoCH)', run:c => {
      const b = breaks(c), marks = b.map(k => (k.dir > 0 ? buy : sell)(c[k.i], k.kind)), z = last(b);
      return { marks, read:z ? say(z.dir, `Latest break is a ${z.dir > 0 ? 'bullish' : 'bearish'} ${z.kind}, ${ago(c, c[z.i])}`) : say(0, 'No break yet') };
    } },
    { id:'fvg', group:'Smart money', name:'Fair value gaps (unfilled)', run:c => {
      let gaps = [];
      for (let i = 0; i < c.length; i++) {
        gaps = gaps.filter(g => g.dir > 0 ? c[i].low > g.low : c[i].high < g.high);
        if (i > 1 && c[i].low > c[i - 2].high) gaps.push({ dir:1, low:c[i - 2].high, high:c[i].low });
        if (i > 1 && c[i].high < c[i - 2].low) gaps.push({ dir:-1, low:c[i].high, high:c[i - 2].low });
      }
      const near = [1, -1].flatMap(d => gaps.filter(g => g.dir === d).slice(-2));
      return { levels:near.flatMap(g => [g.high, g.low].map((price, j) => ({ price, color:g.dir > 0 ? UP : DN, title:j ? '' : `${g.dir > 0 ? 'Bull' : 'Bear'} FVG` }))), read:say(0, `${gaps.filter(g => g.dir > 0).length} bullish and ${gaps.filter(g => g.dir < 0).length} bearish gaps still open`) };
    } },
    { id:'ob', group:'Smart money', name:'Order blocks', run:(c, px) => {
      let found = {};
      breaks(c).forEach(k => { for (let j = k.i - 1; j >= Math.max(0, k.i - 15); j--) if (k.dir > 0 ? c[j].close < c[j].open : c[j].close > c[j].open) { found[k.dir] = { dir:k.dir, i:k.i, high:c[j].high, low:c[j].low }; break; } });
      const live = Object.values(found).filter(o => !c.slice(o.i + 1).some(x => o.dir > 0 ? x.close < o.low : x.close > o.high));
      return { levels:live.flatMap(o => [o.high, o.low].map((price, j) => ({ price, color:o.dir > 0 ? BLUE : VIO, title:j ? '' : `${o.dir > 0 ? 'Demand' : 'Supply'} OB` }))), read:say(0, live.length ? live.map(o => `${o.dir > 0 ? 'Demand' : 'Supply'} ${px(o.low)} – ${px(o.high)}`).join(', ') : 'No unbroken block') };
    } }
  ];
  return { LIST };
})();
