// Romanz's own TradingView scripts, rewritten in JavaScript with each script's default settings.
// Like the originals they work on CLOSED candles only. ctx = { sym, g, m5, forming, biasAt(tfSeconds, epoch), pip, set, buf }
const MINE = (() => {
  const UP = '#5BE3A4', DN = '#FF6B6B', GOLD = '#D4AF37', WHITE = '#EDEBE4', TEAL = '#35D6E0', PINK = '#FF5CCB', ORANGE = '#FFA53A';
  const ema = (v, n) => { const k = 2 / (n + 1), out = []; let e = null, s = 0; v.forEach((x, i) => { if (i < n) s += x; if (i === n - 1) e = s / n; else if (i >= n) e = x * k + e * (1 - k); out.push(e); }); return out; };
  const atr = (c, n) => { const out = []; let e = null, s = 0; c.forEach((x, i) => { const tr = i ? Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)) : x.high - x.low; if (i < n) s += tr; if (i === n - 1) e = s / n; else if (i >= n) e = (e * (n - 1) + tr) / n; out.push(e); }); return out; };
  // pivot with `side` candles each side; equal values allowed on the left only
  const isPivot = (c, i, side, hi) => { if (i < side || i + side >= c.length) return false; for (let j = 1; j <= side; j++) { if (hi ? c[i - j].high > c[i].high || c[i + j].high >= c[i].high : c[i - j].low < c[i].low || c[i + j].low <= c[i].low) return false; } return true; };
  const mark = (x, dir, text) => ({ epoch:x.epoch, up:dir > 0, color:dir > 0 ? UP : DN, text });
  const rTxt = r => (r >= 0 ? '+' : '') + r.toFixed(2) + 'R';
  const say = (dir, text) => ({ dir, text });

  // ───────────────────────── Kim Box - Signals v5 (EAT) ─────────────────────────
  function kim(m5, ctx) {
    const o = ctx.set, boxSec = { '15M':900, '30M':1800, 'H1':3600 }[o.tf] || 3600, retest = o.mode === 'Retest + confirm';
    const sessions = [['asia', 'tasia', 'Asia'], ['london', 'tlon', 'London'], ['ny', 'tny', 'New York']].filter(x => o[x[0]]).map(([, t, name]) => {
      const [h, m] = o[t].split(':').map(Number); return { name, start:h * 3600 + m * 60, wasIn:false, box:null, act:false, trades:0, rDir:0, rCnt:0, rTouch:false, rExt:null, rLock:false, trade:null };
    });
    const marks = [], stats = { n:0, tp1:0, tp2:0, sl:0 };
    const levels = (s, t, entry) => {
      const long = t.dir === 1, H = s.box.high - s.box.low, b = s.box;
      t.entry = entry;
      t.stop = o.slRef === 'Opposite box edge' ? (long ? b.low - ctx.buf : b.high + ctx.buf)
        : o.slRef === 'Retest extreme' && retest && t.ext != null ? (long ? t.ext - ctx.buf : t.ext + ctx.buf)
        : (long ? b.high - ctx.buf : b.low + ctx.buf);
      const base = o.from === 'Entry' ? entry : (long ? b.high : b.low);
      t.tp1 = base + t.dir * H * o.tp1 / 100; t.tp2 = base + t.dir * H * o.tp2 / 100;
    };
    for (let i = 0; i < m5.length; i++) {
      const c = m5[i], tod = (c.epoch + 10800) % 86400, h1 = ctx.biasAt(3600, c.epoch), h4 = ctx.biasAt(14400, c.epoch);
      const buyOK = h1 === 1 && h4 === 1, sellOK = h1 === -1 && h4 === -1;
      for (const s of sessions) {
        const since = (tod - s.start + 86400) % 86400, inOpen = since < boxSec;
        if (inOpen) {
          if (!s.wasIn) s.open = { high:c.high, low:c.low, at:c.epoch - since }; else { s.open.high = Math.max(s.open.high, c.high); s.open.low = Math.min(s.open.low, c.low); }
        } else if (s.wasIn) {
          Object.assign(s, { box:{ ...s.open, name:s.name, end:s.open.at + boxSec, until:s.open.at + o.win * 3600, done:true }, trades:0, act:false, rDir:0, rCnt:0, rTouch:false, rExt:null, rLock:false, trade:null });
        }
        s.wasIn = inOpen;
        const b = s.box;
        if (s.act) {
          const t = s.trade;
          if (c.epoch >= b.until) { t.state = 'expired'; s.act = false; }
          else {
            if (t.state === 'pending') { levels(s, t, c.open); t.state = 'open'; }
            const long = t.dir === 1, slHit = long ? c.low <= t.stop : c.high >= t.stop, t1 = long ? c.high >= t.tp1 : c.low <= t.tp1, t2 = long ? c.high >= t.tp2 : c.low <= t.tp2;
            if (slHit) { stats.sl++; t.state = 'stopped'; s.act = false; }     // same candle as a target: stop counted first
            else {
              if ((t1 || t2) && !t.tp1Hit) { t.tp1Hit = true; stats.tp1++; }
              if (t2) { stats.tp2++; t.state = 'target'; s.act = false; }
            }
          }
        }
        if (!s.act && b && c.epoch > b.at && c.epoch < b.until && s.trades < o.boxTrades) {
          let dir = 0;
          if (!retest) dir = c.close > b.high && buyOK ? 1 : c.close < b.low && sellOK ? -1 : 0;
          else if (s.rDir === 0) {
            const inside = c.close <= b.high && c.close >= b.low;
            if (s.rLock) { if (inside) s.rLock = false; }
            else if ((c.close > b.high && buyOK) || (c.close < b.low && sellOK)) { s.rDir = c.close > b.high ? 1 : -1; s.rCnt = 0; s.rTouch = false; s.rExt = null; marks.push({ epoch:c.epoch, up:s.rDir > 0, color:'#9A9DA8', text:'BREAK' }); }
          } else {
            const long = s.rDir === 1, edge = long ? b.high : b.low; s.rCnt++;
            if (long ? c.close < edge : c.close > edge) { s.rDir = 0; s.rTouch = false; s.rExt = null; }
            else {
              if (long ? c.low <= edge : c.high >= edge) s.rTouch = true;
              if (s.rTouch) s.rExt = s.rExt == null ? (long ? c.low : c.high) : long ? Math.min(s.rExt, c.low) : Math.max(s.rExt, c.high);
              if (s.rTouch && (long ? c.close > edge && c.close > c.open && buyOK : c.close < edge && c.close < c.open && sellOK)) dir = s.rDir;
              else if (s.rCnt >= o.retestWin) { s.rDir = 0; s.rTouch = false; s.rExt = null; s.rLock = true; }
            }
          }
          if (dir) {
            s.act = true; s.trades++; stats.n++;
            s.trade = { dir, state:'pending', tp1Hit:false, sigT:c.epoch, ext:s.rExt, name:s.name, box:b };
            levels(s, s.trade, c.close);                 // estimate until the next candle opens
            marks.push(mark(c, dir, `${s.name} ${dir > 0 ? 'BUY' : 'SELL'}`));
            s.rDir = 0; s.rTouch = false;
          }
        }
      }
    }
    // entry for a fresh signal = open of the candle that is forming now
    sessions.forEach(s => { if (s.act && s.trade.state === 'pending' && ctx.forming) levels(s, s.trade, ctx.forming.open); });
    return { sessions, marks, stats };
  }

  // ───────────────────────── EMA + Williams Fractals v4.2 ─────────────────────────
  function fractals(c, px) {
    const close = c.map(x => x.close), e = ema(close, 50), a = atr(c, 14);
    let hi = null, lo = null, hiAt = null, loAt = null, hiUsed = false, loUsed = false, t = null, last = '—', net = 0, w = 0, be = 0, l = 0, ranging = false, up = false, down = false, why = '';
    const marks = [], crosses = [];
    for (let i = 0; i < c.length; i++) {
      const x = c[i];
      if (isPivot(c, i - 2, 2, true)) { hi = c[i - 2].high; hiAt = c[i - 2]; hiUsed = false; }
      if (isPivot(c, i - 2, 2, false)) { lo = c[i - 2].low; loAt = c[i - 2]; loUsed = false; }
      crosses.push(i && e[i - 1] != null && ((x.close > e[i] && close[i - 1] <= e[i - 1]) || (x.close < e[i] && close[i - 1] >= e[i - 1])) ? 1 : 0);
      if (e[i] == null || e[i - 3] == null || a[i] == null) continue;
      const slope = e[i] - e[i - 3], flat = Math.abs(slope) < .1 * a[i], chop = crosses.slice(-20).reduce((s, v) => s + v, 0) >= 3;
      ranging = flat || chop; why = flat ? 'Flat EMA' : chop ? 'Choppy' : '';
      up = slope > 0 && !flat && x.close > e[i]; down = slope < 0 && !flat && x.close < e[i];
      let closed = false;
      if (t) {
        const d = t.dir, stopHit = d === 1 ? x.low <= t.stop : x.high >= t.stop;
        if (stopHit) {
          const r = d * (t.stop - t.entry) / t.risk; closed = true; net += r; if (r > .0001) w++; else if (r >= -.0001) be++; else l++;
          last = `${t.trail ? 'TSL' : 'SL'} ${rTxt(r)}`; marks.push({ epoch:x.epoch, up:d < 0, color:r > 0 ? UP : r < -.0001 ? DN : '#9A9DA8', text:rTxt(r) }); t = null;
        } else if (!t.trail && (d === 1 ? x.high > t.tp : x.low < t.tp)) { t.trail = true; t.stop = t.entry; t.peak = d === 1 ? x.high : x.low; }
        else if (t.trail) {
          if (d === 1) { t.peak = Math.max(t.peak, x.high); t.stop = Math.max(t.stop, t.peak - t.risk); }
          else { t.peak = Math.min(t.peak, x.low); t.stop = Math.min(t.stop, t.peak + t.risk); }
        }
      }
      const gap = hi != null && lo != null ? hi - lo : 0;
      if (!t && !closed && !ranging && gap >= .5 * a[i] && hi != null && lo != null) {
        const buy = up && x.close > hi && close[i - 1] <= hi && !hiUsed, sell = !buy && down && x.close < lo && close[i - 1] >= lo && !loUsed;
        if (buy || sell) {
          const d = buy ? 1 : -1, entry = buy ? hi : lo, sl = buy ? lo : hi;
          t = { dir:d, entry, stop:sl, tp:entry + d * gap, risk:Math.abs(entry - sl), trail:false, peak:entry, at:i };
          if (buy) hiUsed = true; else loUsed = true;
          marks.push(mark(x, d, buy ? 'BUY' : 'SELL'));
        }
      }
    }
    if (hiAt) marks.push({ epoch:hiAt.epoch, up:false, color:DN, text:'▼', keep:true });
    if (loAt) marks.push({ epoch:loAt.epoch, up:true, color:UP, text:'▲', keep:true });
    const price = close[close.length - 1], gap = hi != null && lo != null ? hi - lo : 0, record = `${w}W ${be}BE ${l}L · ${w + be + l ? Math.round(w / (w + be + l) * 100) : 0}%`;
    let levels = [], rows, read;
    if (t) {
      levels = [{ price:t.entry, color:t.dir > 0 ? UP : DN, title:t.dir > 0 ? 'EF BUY' : 'EF SELL' }, { price:t.stop, color:t.trail ? PINK : ORANGE, title:t.trail ? 'EF TSL' : 'EF SL' }, { price:t.tp, color:TEAL, title:'EF TP' }];
      rows = [[t.dir > 0 ? 'LONG ▲' : 'SHORT ▼', t.trail ? 'TRAILING' : 'OPEN'], ['Entry', px(t.entry)], [t.trail ? 'Trail stop' : 'Stop loss', px(t.stop)], ['Target', t.trail ? 'Passed ✓' : px(t.tp)], ['Now', rTxt(t.dir * (price - t.entry) / t.risk)], ['Bars open', c.length - 1 - t.at]];
      read = say(t.dir, `In a ${t.dir > 0 ? 'buy' : 'sell'} from ${px(t.entry)}`);
    } else {
      const buyAt = !ranging && up && hi != null && !hiUsed, sellAt = !ranging && down && lo != null && !loUsed;
      if (buyAt) levels.push({ price:hi, color:UP, title:'Buy above' });
      if (sellAt) levels.push({ price:lo, color:DN, title:'Sell below' });
      rows = [['NO TRADE', ranging ? 'RANGING' : 'WAITING'], ['Bias', why || (up ? 'Up ▲' : down ? 'Down ▼' : 'Mixed')], ['Buy if close >', buyAt ? px(hi) : '—'], ['Sell if close <', sellAt ? px(lo) : '—'], ['Fractal gap', px(gap)]];
      read = say(ranging ? 0 : up ? 1 : down ? -1 : 0, ranging ? `Ranging (${why}), no trade` : buyAt ? `Buy above ${px(hi)}` : sellAt ? `Sell below ${px(lo)}` : 'Waiting');
    }
    rows.push(['Record', record], ['Net / Last', `${rTxt(net)} · ${last}`]);
    return { lines:[{ data:c.map((x, i) => ({ epoch:x.epoch, value:e[i], color:x.close >= e[i] ? UP : DN })).filter(p => p.value != null), color:UP, title:'EMA 50' }], marks, levels, rows, read };
  }

  // ───────────────────────── Tom Camp Liquidity Sweep Pro v4 ─────────────────────────
  function tomcamp(c, px, ctx) {
    const g = ctx.g, on = [900, 1800, 3600, 14400].includes(g), autoH1 = g <= 1800, a = atr(c, 14);
    let swH = [], swL = [], fv = [], s = null, last = 'None yet';
    const marks = [], paint = {};
    for (let i = 0; i < c.length; i++) {
      const x = c[i];
      swH = swH.filter(p => !(x.high > p)); swL = swL.filter(p => !(x.low < p)); fv = fv.filter(z => !(x.low < z.t && x.high > z.b));
      if (isPivot(c, i - 5, 5, true)) swH.push(c[i - 5].high);
      if (isPivot(c, i - 5, 5, false)) swL.push(c[i - 5].low);
      if (i > 1 && x.low > c[i - 2].high && x.low - c[i - 2].high >= .1 * (a[i] || 0)) fv.push({ t:x.low, b:c[i - 2].high });
      if (i > 1 && x.high < c[i - 2].low && c[i - 2].low - x.high >= .1 * (a[i] || 0)) fv.push({ t:c[i - 2].low, b:x.high });
      swH = swH.slice(-40); swL = swL.slice(-40); fv = fv.slice(-40);
      if (s && s.active && i > s.at) {
        if (!s.e2Filled) s.e2Filled = s.dir === 1 ? x.low <= s.e2 : x.high >= s.e2;
        const sl = s.dir === 1 ? x.low <= s.sl : x.high >= s.sl, tp = s.dir === 1 ? x.high >= s.tp : x.low <= s.tp;
        if (sl || tp) { s.active = false; last = sl ? 'SL hit' : 'TP hit'; }
      }
      if (!on || !i) continue;
      const bias = ctx.biasAt(autoH1 ? 3600 : 14400, x.epoch);
      const bull = x.low < c[i - 1].low && x.close > c[i - 1].open && bias === 1, bear = x.high > c[i - 1].high && x.close < c[i - 1].open && bias === -1;
      if (!bull && !bear) continue;
      const long = bull, e1 = x.close, sl = long ? x.low : x.high, risk = Math.abs(e1 - sl); if (!risk) continue;
      const wicks = long ? swH.filter(p => p > e1) : swL.filter(p => p < e1), gaps = fv.map(z => long ? z.b : z.t).filter(p => long ? p > e1 : p < e1);
      const near = list => list.length ? (long ? Math.min(...list) : Math.max(...list)) : null, w = near(wicks), f = near(gaps);
      let tp = null, kind = 'RR 2';
      if (w != null && (f == null || (long ? w <= f : w >= f))) { tp = w; kind = 'Wick'; } else if (f != null) { tp = f; kind = 'FVG'; }
      if (tp == null) tp = e1 + (long ? 2 : -2) * risk;
      s = { dir:long ? 1 : -1, e1, e2:(x.high + x.low) / 2, sl, tp, kind, at:i, active:true, e2Filled:false };
      marks.push(mark(x, s.dir, long ? 'BUY' : 'SELL')); paint[x.epoch] = long ? '#00C853' : '#FF1744';
    }
    const h1 = ctx.biasAt(3600, c[c.length - 1].epoch), h4 = ctx.biasAt(14400, c[c.length - 1].epoch), b = v => v === 1 ? '▲ Bullish' : v === -1 ? '▼ Bearish' : '– Neutral';
    const act = s && s.active;
    const levels = act ? [{ price:s.e1, color:s.dir > 0 ? '#00C853' : '#FF1744', title:'TC E1' }, { price:s.e2, color:'#FFE600', title:'TC E2 (50%)' }, { price:s.sl, color:DN, title:'TC SL' }, { price:s.tp, color:'#00E676', title:'TC TP' }] : [];
    const rows = [['H1 bias', b(h1)], ['H4 bias', b(h4)], ['Bias filter', `Auto (${autoH1 ? 'H1' : 'H4'})`], ['Signal', !on ? 'Signals off on this TF' : act ? (s.dir > 0 ? '▲ BUY signal formed' : '▼ SELL signal formed') : 'No active setup'], ['Entry 1 (close)', act ? px(s.e1) : '—'], ['Entry 2 (50%)', act ? px(s.e2) + (s.e2Filled ? ' ✔' : '') : '—'], ['Stop loss', act ? px(s.sl) : '—'], ['Take profit', act ? `${px(s.tp)} (${s.kind})` : '—'], ['Last result', last]];
    return { marks, paint, levels, rows, read:!on ? say(0, 'Signals only on M15, M30, H1 and H4. Switch timeframe.') : act ? say(s.dir, `${s.dir > 0 ? 'Buy' : 'Sell'} setup, entry ${px(s.e1)}`) : say(0, `No active setup (last: ${last})`) };
  }

  // ───────────────────────── EMA Trend + Inside Bar Breakout ─────────────────────────
  function insideBar(c, px) {
    const f = ema(c.map(x => x.high), 10), s = ema(c.map(x => x.high), 20), marks = [], paint = {};
    let ib = null, sig = null;
    for (let i = 0; i < c.length; i++) {
      const x = c[i], inside = i > 0 && x.high < c[i - 1].high && x.low > c[i - 1].low;
      const bull = f[i] > s[i] && x.close > f[i], bear = s[i] != null && f[i] < s[i] && x.close < f[i];
      if (sig && !sig.done && i > sig.at) { const d = sig.dir; if (d > 0 ? x.low <= sig.sl : x.high >= sig.sl) sig.done = 'SL hit'; else if (d > 0 ? x.high >= sig.tp : x.low <= sig.tp) sig.done = 'TP hit'; }
      if (inside) paint[x.epoch] = bull ? '#00E5FF' : bear ? '#E040FB' : '#8A8F9C';
      if (ib && i > ib.at && !inside) {
        let dir = 0;
        if (i - ib.at > 5) ib = null;
        else if (x.close > ib.high) { if (bull) dir = 1; ib = null; }
        else if (x.close < ib.low) { if (bear) dir = -1; ib = null; }
        if (dir) {
          const prev = sig; const box = marks.box;
          const sl = dir > 0 ? marks.low : marks.high, risk = Math.abs(x.close - sl);
          sig = { dir, entry:x.close, sl, tp:x.close + dir * risk * 3, at:i, done:'' };
          marks.push(mark(x, dir, dir > 0 ? 'BUY' : 'SELL'));
        }
      }
      if (inside) { ib = { high:x.high, low:x.low, at:i }; marks.high = x.high; marks.low = x.low; }
    }
    const i = c.length - 1, trend = f[i] > s[i] && c[i].close > f[i] ? 1 : f[i] < s[i] && c[i].close < f[i] ? -1 : 0;
    const waiting = ib && i - ib.at <= 5, live = sig && !sig.done;
    const levels = [];
    if (waiting) levels.push({ price:ib.high, color:'#00E5FF', title:'IB high' }, { price:ib.low, color:'#00E5FF', title:'IB low' });
    if (live) levels.push({ price:sig.entry, color:WHITE, title:'IB entry' }, { price:sig.sl, color:DN, title:'IB SL' }, { price:sig.tp, color:UP, title:'IB TP 1:3' });
    const rows = [['Trend (EMA 10/20 high)', trend > 0 ? '▲ Bullish' : trend < 0 ? '▼ Bearish' : '– None'], ['Inside bar', waiting ? `Waiting ${px(ib.low)} – ${px(ib.high)}` : 'None active'], ['Last signal', sig ? `${sig.dir > 0 ? 'BUY' : 'SELL'} ${px(sig.entry)}` : '—'], ['Stop loss', sig ? px(sig.sl) : '—'], ['Take profit 1:3', sig ? px(sig.tp) : '—'], ['Status', sig ? sig.done || 'Running' : '—']];
    return {
      lines:[{ data:c.map((x, k) => ({ epoch:x.epoch, value:f[k] })).filter(p => p.value != null), color:'#2ECC71', title:'IB EMA 10' }, { data:c.map((x, k) => ({ epoch:x.epoch, value:s[k] })).filter(p => p.value != null), color:'#FF5252', title:'IB EMA 20' }],
      marks, paint, levels, rows,
      read:live ? say(sig.dir, `${sig.dir > 0 ? 'Buy' : 'Sell'} running from ${px(sig.entry)}`) : waiting ? say(trend, `Inside bar, waiting for a close outside`) : say(trend, trend ? `${trend > 0 ? 'Bullish' : 'Bearish'} trend, no inside bar setup` : 'No trend')
    };
  }

  const LIST = [
    { id:'kim', group:'My indicators', name:'Kim Box - Signals v5', run:(c, px, ctx) => {
      if (ctx.g > 3600 || !ctx.m5.length) return { read:say(0, 'Shown on H1 charts and lower') };
      const r = kim(ctx.m5, ctx), n = r.stats;
      return { marks:r.marks.map(m => ({ ...m, epoch:Math.floor(m.epoch / ctx.g) * ctx.g })), read:say(0, `${n.n} signals in the loaded days: ${n.tp2} reached TP2, ${n.sl} stopped`) };
    } },
    { id:'efr', group:'My indicators', name:'EMA + Williams Fractals v4.2', run:fractals },
    { id:'tcs', group:'My indicators', name:'Tom Camp Liquidity Sweep Pro v4', run:tomcamp },
    { id:'eib', group:'My indicators', name:'EMA Trend + Inside Bar Breakout', run:insideBar }
  ];
  return { kim, LIST };
})();
