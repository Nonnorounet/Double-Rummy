/* Double Rummy rules engine: pure functions on a plain JSON state, shared by the page, the host and the tests.
   Cards: {id, r, s}. r 1..13 (1 = Ace), joker r 0 with s 'J'. Two 54-card packs = 108 cards.
   Pack: index 0 is the top. Discard pile: last item is the top. */
(function (root) {
  'use strict';
  const SUITS = ['S', 'H', 'D', 'C'];
  const CONTRACTS = [
    [{ t: 'run', n: 3 }], [{ t: 'set', n: 3 }], [{ t: 'run', n: 3 }, { t: 'set', n: 3 }],
    [{ t: 'run', n: 4 }], [{ t: 'set', n: 4 }], [{ t: 'run', n: 4 }, { t: 'set', n: 4 }], 'out'];
  const HAND = 10, ROUNDS = 7;

  const isJ = c => c.r === 0;
  const points = c => c.r === 0 ? 15 : c.r === 1 ? 11 : c.r >= 11 ? 10 : c.r;
  const plain = c => ({ id: c.id, r: c.r, s: c.s });

  function newDeck() {
    const d = []; let id = 0;
    for (let p = 0; p < 2; p++) {
      for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ id: id++, r, s });
      d.push({ id: id++, r: 0, s: 'J' }); d.push({ id: id++, r: 0, s: 'J' });
    }
    return d;
  }
  function shuffle(a, rng) {
    rng = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* A group of cards on its own: a set (same rank, duplicates allowed) or a run (same suit, in sequence,
     Ace low or high, no wrap). At most one joker. Returns the table form or null. */
  function analyse(cards) {
    if (!cards || cards.length < 3) return null;
    const js = cards.filter(isJ), nj = cards.filter(c => !isJ(c));
    if (js.length > 1) return null;
    if (nj.every(c => c.r === nj[0].r))
      return { type: 'set', rank: nj[0].r, cards: [...nj.map(plain), ...js.map(j => ({ ...plain(j), v: nj[0].r }))] };
    if (!nj.every(c => c.s === nj[0].s)) return null;
    const aces = nj.filter(c => c.r === 1).length;
    for (let mask = 0; mask < (1 << aces); mask++) {
      let k = 0;
      const vals = nj.map(c => ({ ...plain(c), v: c.r === 1 ? (((mask >> (k++)) & 1) ? 14 : 1) : c.r })).sort((a, b) => a.v - b.v);
      if (vals.some((x, i) => i && x.v === vals[i - 1].v)) continue;
      const lo = vals[0].v, hi = vals[vals.length - 1].v, missing = hi - lo + 1 - vals.length;
      if (missing > js.length) continue;
      if (js.length) {
        let jv;
        if (missing === 1) { for (let v = lo; v <= hi; v++) if (!vals.some(x => x.v === v)) jv = v; }
        else { jv = hi < 14 ? hi + 1 : lo - 1; if (jv < 1) continue; }
        vals.push({ ...plain(js[0]), v: jv }); vals.sort((a, b) => a.v - b.v);
      }
      return { type: 'run', suit: nj[0].s, cards: vals };
    }
    return null;
  }

  /* Add cards to a group already on the table. No jokers may be added. */
  function tryAdd(g, cards) {
    if (!cards.length || cards.some(isJ)) return null;
    if (g.type === 'set') return cards.every(c => c.r === g.rank) ? { ...g, cards: [...g.cards, ...cards.map(plain)] } : null;
    if (!cards.every(c => c.s === g.suit)) return null;
    const aces = cards.filter(c => c.r === 1).length;
    for (let mask = 0; mask < (1 << aces); mask++) {
      let k = 0;
      const add = cards.map(c => ({ ...plain(c), v: c.r === 1 ? (((mask >> (k++)) & 1) ? 14 : 1) : c.r }));
      const all = [...g.cards, ...add].sort((a, b) => a.v - b.v);
      if (all.every((x, i) => !i || x.v === all[i - 1].v + 1)) return { ...g, cards: all };
    }
    return null;
  }

  const fits = (an, req) => an && an.type === req.t && an.cards.length >= req.n;
  /* Do these analysed groups contain the round's required put-down? Extra groups are allowed. */
  function meets(ans, contract) {
    if (contract.length === 1) return ans.some(a => fits(a, contract[0]));
    return ans.some((a, i) => fits(a, contract[0]) && ans.some((b, j) => j !== i && fits(b, contract[1])));
  }

  function newGame(players, dealer, rng) {
    const s = {
      v: 1, players: players.map(p => ({ ...p })), n: players.length, round: 0, dealer: dealer || 0,
      pack: shuffle(newDeck(), rng), scores: players.map(() => []), seq: 0
    };
    startRound(s); return s;
  }

  function startRound(s) {
    s.hands = s.players.map(() => []); s.down = s.players.map(() => false);
    s.table = []; s.discard = []; s.gid = 0; s.outBy = null; s.roundPts = null;
    for (let k = 0; k < HAND; k++) for (let i = 1; i <= s.n; i++) s.hands[(s.dealer + i) % s.n].push(s.pack.shift());
    s.discard.push(s.pack.shift());
    s.turn = (s.dealer + 1) % s.n; s.phase = 'draw'; s.drawn = null;
    s.last = { k: 'deal', p: s.dealer }; s.seq++;
  }

  /* The discard pile (minus its top card) is turned over, unshuffled, to become the new pack. */
  function refill(s) {
    if (s.discard.length < 2) return;
    const top = s.discard.pop(); s.pack = s.discard; s.discard = [top];
  }

  function endRound(s, p) {
    const pts = s.hands.map(h => h.reduce((a, c) => a + points(c), 0)); pts[p] = 0;
    pts.forEach((v, i) => s.scores[i].push(v));
    s.outBy = p; s.roundPts = pts; s.phase = s.round === ROUNDS - 1 ? 'gameEnd' : 'roundEnd';
  }

  /* End of round: all cards go to the bottom of the pack. No shuffle. */
  function nextRound(s) {
    s.pack.push(...s.discard.map(plain));
    for (const g of s.table) s.pack.push(...g.cards.map(plain));
    for (const h of s.hands) s.pack.push(...h.map(plain));
    s.round++; s.dealer = (s.dealer + 1) % s.n;
    startRound(s);
  }

  function act(s, p, a) {
    if (!a || typeof a !== 'object') return 'bad';
    if (a.type === 'next') { if (s.phase !== 'roundEnd') return 'notNow'; nextRound(s); return null; }
    if (s.phase !== 'draw' && s.phase !== 'play') return 'notNow';
    if (p !== s.turn) return 'notYourTurn';
    const hand = s.hands[p], r7 = CONTRACTS[s.round] === 'out';
    const pick = ids => {
      if (!Array.isArray(ids)) return null;
      const out = [];
      for (const id of ids) { const c = hand.find(x => x.id === id); if (!c || out.includes(c)) return null; out.push(c); }
      return out;
    };
    const remove = cs => { for (const c of cs) hand.splice(hand.indexOf(c), 1); };
    const groupsOf = () => {
      if (!Array.isArray(a.groups) || !a.groups.length) return 'badCards';
      const gs = a.groups.map(pick); if (gs.some(g => !g)) return 'badCards';
      const flat = gs.flat(); if (new Set(flat).size !== flat.length) return 'badCards';
      const ans = gs.map(analyse); if (ans.some(x => !x)) return 'badGroup';
      return { gs, ans, flat };
    };

    if (a.type === 'draw') {
      if (s.phase !== 'draw') return 'alreadyDrew';
      let c;
      if (a.from === 'discard') { if (!s.discard.length) return 'emptyDiscard'; c = s.discard.pop(); }
      else { if (!s.pack.length) refill(s); if (!s.pack.length) return 'emptyPack'; c = s.pack.shift(); }
      hand.push(c); s.drawn = c.id; s.phase = 'play';
      s.last = { k: 'draw', p, from: a.from === 'discard' ? 'discard' : 'pack', card: a.from === 'discard' ? plain(c) : null };
    } else if (a.type === 'lay') {
      if (s.phase !== 'play') return 'drawFirst';
      if (r7) return 'allOutOnly';
      const g = groupsOf(); if (typeof g === 'string') return g;
      if (hand.length - g.flat.length < 1) return 'keepOne';
      if (!s.down[p] && !meets(g.ans, CONTRACTS[s.round])) return 'contract';
      remove(g.flat);
      for (const an of g.ans) s.table.push({ id: s.gid++, owner: p, ...an });
      s.down[p] = true; s.last = { k: 'lay', p, n: g.flat.length };
    } else if (a.type === 'add') {
      if (s.phase !== 'play') return 'drawFirst';
      if (r7) return 'allOutOnly';
      if (!s.down[p]) return 'notDown';
      const cs = pick(a.cards); if (!cs || !cs.length) return 'badCards';
      if (hand.length - cs.length < 1) return 'keepOne';
      const gi = s.table.findIndex(g => g.id === a.group); if (gi < 0) return 'badCards';
      const ng = tryAdd(s.table[gi], cs); if (!ng) return cs.some(isJ) ? 'noJokerAdd' : 'badAdd';
      s.table[gi] = ng; remove(cs);
      s.last = { k: 'add', p, n: cs.length, owner: ng.owner };
    } else if (a.type === 'discard') {
      if (s.phase !== 'play') return 'drawFirst';
      const cs = pick([a.card]); if (!cs) return 'badCards';
      remove(cs); s.discard.push(plain(cs[0]));
      s.last = { k: 'discard', p, card: plain(cs[0]) };
      if (!hand.length) endRound(s, p);
      else { s.turn = (p + 1) % s.n; s.phase = 'draw'; s.drawn = null; }
    } else if (a.type === 'out') {
      if (s.phase !== 'play') return 'drawFirst';
      if (!r7) return 'notAllOut';
      const g = groupsOf(); if (typeof g === 'string') return g;
      if (g.flat.length !== hand.length) return 'allCards';
      remove(g.flat);
      for (const an of g.ans) s.table.push({ id: s.gid++, owner: p, ...an });
      s.down[p] = true; s.last = { k: 'out', p };
      endRound(s, p);
    } else return 'bad';
    s.seq++;
    return null;
  }

  /* What one seat may see. Other hands are counts until the round ends. The pack is a count. */
  function viewFor(s, p) {
    const reveal = s.phase === 'roundEnd' || s.phase === 'gameEnd';
    return {
      v: s.v, players: s.players.map(x => ({ name: x.name, kind: x.kind, off: !!x.off })), n: s.n, round: s.round,
      dealer: s.dealer, turn: s.turn, phase: s.phase, drawn: s.turn === p ? s.drawn : null,
      hands: s.hands.map((h, i) => (reveal || i === p) ? h : h.length),
      down: s.down, table: s.table, discard: s.discard.slice(-1), discardN: s.discard.length, packN: s.pack.length,
      scores: s.scores, outBy: s.outBy, roundPts: s.roundPts, last: s.last, seq: s.seq
    };
  }

  /* ---------- Computer players ---------- */
  function candidates(hand) {
    const out = [], J = hand.find(isJ), nj = hand.filter(c => !isJ(c));
    const byR = {};
    nj.forEach(c => (byR[c.r] = byR[c.r] || []).push(c));
    for (const r in byR) {
      const cs = byR[r].slice(0, 8);
      for (let m = 1; m < (1 << cs.length); m++) {
        const sub = cs.filter((_, i) => (m >> i) & 1);
        if (sub.length >= 3) out.push(sub);
        if (J && sub.length >= 2) out.push([...sub, J]);
      }
    }
    for (const su of SUITS) {
      const byV = {};
      nj.filter(c => c.s === su).forEach(c => {
        if (c.r === 1) { (byV[1] = byV[1] || []).push(c); (byV[14] = byV[14] || []).push(c); }
        else (byV[c.r] = byV[c.r] || []).push(c);
      });
      for (let lo = 1; lo <= 12; lo++) {
        let gaps = 0;
        for (let hi = lo; hi <= 14; hi++) {
          if (!byV[hi]) gaps++;
          if (gaps > (J ? 1 : 0)) break;
          if (hi - lo < 2) continue;
          const used = new Set(), g = []; let ok = true;
          for (let v = lo; v <= hi; v++) {
            if (!byV[v]) { g.push(J); continue; }
            const c = byV[v].find(x => !used.has(x.id)); if (!c) { ok = false; break; }
            used.add(c.id); g.push(c);
          }
          if (ok && g.filter(c => c !== J).length >= 2) out.push(g);
        }
      }
    }
    return out.filter(g => analyse(g));
  }
  const disjoint = (a, b) => !a.some(c => b.includes(c));
  const jokerCost = gs => gs.flat().filter(isJ).length;

  function partition(hand) {
    const cands = candidates(hand);
    const rec = (rem, acc) => {
      if (!rem.length) return acc;
      const first = rem[0];
      for (const g of cands) {
        if (!g.includes(first) || !g.every(c => rem.includes(c))) continue;
        const res = rec(rem.filter(c => !g.includes(c)), [...acc, g]);
        if (res) return res;
      }
      return null;
    };
    return rec(hand.slice(), []);
  }

  function findContract(hand, contract) {
    const cs = candidates(hand), a0 = analyse;
    let best = null, bestScore = -1e9;
    const consider = gs => {
      const n = gs.flat().length; if (hand.length - n < 1) return;
      const sc = n - jokerCost(gs) * 3;
      if (sc > bestScore) { bestScore = sc; best = gs; }
    };
    if (contract.length === 1) { for (const g of cs) if (fits(a0(g), contract[0])) consider([g]); }
    else for (const g of cs) if (fits(a0(g), contract[0]))
      for (const h of cs) if (fits(a0(h), contract[1]) && disjoint(g, h)) consider([g, h]);
    return best;
  }

  function keepScore(c, hand, s) {
    if (isJ(c)) return 1000;
    const ct = s && s.round < 6 ? CONTRACTS[s.round] : null;
    const wantSet = !ct || ct.some(q => q.t === 'set'), wantRun = !ct || ct.some(q => q.t === 'run');
    const down = s && s.down && s.turn != null && s.down[s.turn];
    let same = 0, k = 0;
    for (const o of hand) {
      if (o === c || o.id === c.id || isJ(o)) continue;
      if (o.r === c.r) same++;
      if (o.s === c.s) {
        const d = Math.min(Math.abs(o.r - c.r), c.r === 1 ? Math.abs(14 - o.r) : 99, o.r === 1 ? Math.abs(14 - c.r) : 99);
        const w = wantRun || down ? 1 : 0.35;
        if (d === 1) k += 8 * w; else if (d === 2) k += 4 * w;
      }
    }
    k += Math.min(same, 3) * (wantSet || down ? 10 : 4);
    return k - points(c) * 0.6;
  }

  function botStep(s, p) {
    const hand = s.hands[p], r7 = CONTRACTS[s.round] === 'out';
    if (s.phase === 'draw') {
      const d = s.discard[s.discard.length - 1];
      let take = false;
      if (d) {
        if (isJ(d)) take = true;
        else if (!r7 && s.down[p] && s.table.some(g => tryAdd(g, [d]))) take = true;
        else {
          const withD = [...hand, d];
          if (r7) take = !!partition(withD) || keepScore(d, withD, s) >= 16;
          else take = candidates(withD).some(g => g.includes(d) && !g.some(isJ)) || keepScore(d, withD, s) >= 18;
        }
      }
      return { type: 'draw', from: take ? 'discard' : 'pack' };
    }
    if (r7) {
      const part = partition(hand);
      if (part) return { type: 'out', groups: part.map(g => g.map(c => c.id)) };
    } else if (!s.down[p]) {
      const gs = findContract(hand, CONTRACTS[s.round]);
      if (gs) return { type: 'lay', groups: gs.map(g => g.map(c => c.id)) };
    } else {
      const extra = candidates(hand).filter(g => hand.length - g.length >= 1)
        .sort((a, b) => (b.length - jokerCost([b]) * 3) - (a.length - jokerCost([a]) * 3))[0];
      if (extra) return { type: 'lay', groups: [extra.map(c => c.id)] };
      if (hand.length > 1) for (const c of hand) {
        if (isJ(c)) continue;
        const g = s.table.find(g => tryAdd(g, [c]));
        if (g) return { type: 'add', group: g.id, cards: [c.id] };
      }
    }
    let worst = hand[0], ws = 1e9;
    for (const c of hand) { const k = keepScore(c, hand, s) + Math.random() * 3 + (c.id === s.drawn && s.last && s.last.from === 'discard' ? 6 : 0); if (k < ws) { ws = k; worst = c; } }
    return { type: 'discard', card: worst.id };
  }

  const api = { SUITS, CONTRACTS, ROUNDS, isJ, points, newDeck, shuffle, analyse, tryAdd, meets, newGame, nextRound, act, viewFor, botStep, candidates, partition, findContract };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DR = api;
})(typeof window !== 'undefined' ? window : globalThis);
