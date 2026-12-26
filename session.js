{
  const $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const spots = [[.3, .17], [.68, .37], [.32, .65], [.62, .85]];
  const book = Book.data, save = Book.save;

  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const lines = say => Array.isArray(say) ? say : [[null, say]];
  const placed = names => names.map((text, i) => text && { text, x: spots[i][0], y: spots[i][1] }).filter(Boolean);

  // ---- the waiting room ----
  const tiles = PATIENTS.map(p => {
    const a = el('a'); a.href = '#' + p.id; a.style.setProperty('--halo', p.halo); a.style.setProperty('--ink', p.ink);
    const canvas = el('canvas'); canvas.setAttribute('aria-hidden', 'true');
    const plate = el('span'), status = el('small');
    plate.append(el('b', p.who), el('i', p.reason), status); a.append(canvas, plate); $('sheets').append(a);
    return { p, status, sheet: new Terrain.Sheet(canvas, p, 70) };
  });
  const mine = (() => {
    const a = el('a', '', 'you'), canvas = el('canvas'), plate = el('span'), why = el('i'), status = el('small');
    a.style.setProperty('--halo', YOU.halo); a.style.setProperty('--ink', YOU.ink); canvas.setAttribute('aria-hidden', 'true');
    plate.append(el('b', YOU.who), why, status); a.append(canvas, plate); $('sheets').append(a);
    return { a, why, status, sheet: new Terrain.Sheet(canvas, YOU, 90) };
  })();
  const paid = () => PATIENTS.map(p => (book.files[p.id]?.names || []).filter(Boolean).length / 4);
  const drawRoom = () => {
    const seen = PATIENTS.filter(p => book.files[p.id]).length;
    $('lease').textContent = !book.years ? 'Six are waiting. Some have been waiting since the Pleistocene.'
      : `You have been practising for ${fmt(book.years)} years. ${seen < 6 ? `${['', 'Five', 'Four', 'Three', 'Two', 'One'][seen]} still to see.` : book.you ? 'You have a file now, too.' : 'They’d like a word.'}`;
    for (const { p, status, sheet } of tiles) {
      const f = book.files[p.id], n = f ? f.names.filter(Boolean).length : 0;
      status.textContent = f ? (n ? `${n} of 4 places named` : 'Seen, nothing named') : '';
      sheet.names = [];
      sheet.age = f ? .6 : 0;
      sheet.draw();
    }
    const ready = seen === 6;
    mine.why.textContent = ready ? YOU.reason : 'Not yet. See the others first.';
    mine.status.textContent = book.you ? `Sat still for ${book.you.still} seconds` : '';
    if (ready) mine.a.href = '#you'; else mine.a.removeAttribute('href');
    if (ready) { mine.sheet.paid = paid(); mine.sheet.age = book.you ? 1 : .35; mine.sheet.names = book.you ? placedOnYou(book.you.names) : []; mine.sheet.draw(); }
  };

  let s = null, sheet = null, last = 0, frame = 0;

  // ---- the seventh appointment ----
  // The contours are yours. Every movement you really make goes through them.
  const yours = [[.3, .12], [.68, .27], [.32, .42], [.66, .57], [.34, .72], [.62, .88]];
  const placedOnYou = names => names.map((text, i) => ({ text, x: yours[i][0], y: yours[i][1] }));
  let y = null;
  const NEED = 7;
  const beginYou = () => {
    const r = $('session').style;
    for (const k of ['field', 'text', 'accent']) r.setProperty('--' + k, YOU[k]);
    y = { still: 0, part: -3, at: 0, moves: 0, shake: 0, quiet: 0, names: [], start: performance.now() };
    sheet = new Terrain.Sheet($('land'), YOU, 110); sheet.paid = paid();
    $('land').setAttribute('aria-label', 'Contour map of you');
    $('hush').hidden = true; speak(YOU.intro); $('tell').textContent = 'Your contours are unsettled.';
    const bar = el('div'), fill = el('i'); bar.id = 'still'; bar.append(fill); $('asks').replaceChildren(bar); y.fill = fill;
    last = performance.now(); cancelAnimationFrame(frame); frame = requestAnimationFrame(watch);
  };
  const fidget = e => {
    if (!y || y.done || e.target.closest?.('#bar') || performance.now() - y.start < 2500) return;
    if (e.type === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 2) return;
    if (y.quiet > 1) { $('tell').textContent = YOU.moved[y.moves % YOU.moved.length]; y.moves++; }
    y.quiet = 0; y.shake = Math.min(3, y.shake + .5); y.part = Math.max(Math.min(y.part, 0), y.part - .06);
  };
  for (const k of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(k, fidget, { passive: true });
  const watch = now => {
    frame = requestAnimationFrame(watch);
    if (now - last < 38) return;
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    y.quiet += dt; y.shake *= Math.exp(-dt * 1.1);
    if (!y.done && y.quiet > .8) {
      y.still += dt; y.part += dt;
      if (y.quiet > 3) $('tell').textContent = 'Your contours are settling.';
      if (y.part >= NEED) {
        const turn = YOU.turns[y.at], [say, name] = turn.say({ moves: y.moves, named: Object.fromEntries(PATIENTS.map(p => [p.id, (book.files[p.id]?.names || []).filter(Boolean).length])) });
        speak([[turn.who, say]]); y.names.push(name); sheet.names = placedOnYou(y.names); y.at++; y.part = 0;
        if (y.at === 6) endYou();
      }
    }
    y.fill.style.transform = `scaleX(${y.done ? 1 : Math.max(0, Math.min(1, y.part / NEED))})`;
    const goal = Math.min(1, (y.at + Math.max(0, y.part) / NEED) / 6);
    sheet.age += (goal - sheet.age) * Math.min(1, dt * 1.6);
    sheet.shake = calm.matches ? 0 : y.shake + (y.done ? 0 : .25);
    sheet.draw(now / 1000);
  };
  const endYou = () => {
    y.done = true; const still = Math.round(y.still), mark = y;
    book.you = { names: y.names, still }; save();
    $('tell').textContent = 'You can move now.';
    // Leave the last thing said on screen long enough to be heard.
    setTimeout(() => {
      if (y !== mark) return;
      const box = el('div', '', 'stage'), dl = el('dl'); box.append(el('p', YOU.close));
      for (const [k, v] of [['Length of session', `${still} seconds, the shortest any of them has ever sat through`], ['Times you moved', String(mark.moves)], ['Fee', YOU.fee], ['Next appointment', YOU.next]]) dl.append(el('dt', k), el('dd', v));
      $('talk').append(box, dl);
      showAsks([['Back to the waiting room', () => { location.hash = 'waiting-room'; }]]);
    }, 5000);
  };

  // ---- a session ----
  let holding = false, latched = false, pressed = 0;
  const speak = (say, cls) => {
    const box = el('div', '', cls);
    for (const [who, text] of lines(say)) { const p = el('p'); if (who) p.append(el('b', who)); p.append(text); box.append(p); }
    $('talk').replaceChildren(box);
  };
  const beat = () => s.p.beats[s.at];
  const mood = () => {
    const more = s.open && beat().wait;
    s.shake = more ? 1 : 0;
    $('tell').textContent = more ? 'The contours are unsettled.' : 'The contours have gone still.';
  };
  const showAsks = list => {
    $('asks').replaceChildren(...list.map(([text, fn]) => { const b = el('button', text); b.type = 'button'; b.onclick = fn; return b; }));
  };
  const begin = () => {
    s.open = true; s.held = 0; s.waited = 0; s.nudged = false;
    speak(beat().say); mood(); $('hush').hidden = false; $('years').textContent = 'Hold';
    $('hushfill').style.transform = 'scaleX(0)';
    showAsks(beat().asks.map(a => [a[0], () => answer(a)]));
  };
  const settle = name => {
    s.open = false; release(); s.names[s.at] = name || null;
    s.total += s.waited; s.goal = (s.at + 1) / 4; sheet.names = placed(s.names); mood();
    $('hush').hidden = true;
    const end = s.at === 3;
    showAsks([[end ? 'Close the session' : 'Go on', () => { if (end) finish(); else { s.at++; begin(); } $('talk').scrollIntoView({ block: 'nearest' }); }]]);
    $('tell').textContent = name ? `A place on the map is now called ${name}.` : 'The contours close over. Whatever that was, it goes unnamed.';
  };
  const answer = a => {
    if (!s.open) return;
    if (a[3] === 'plume') sheet.plume = true;
    s.waited += 1; speak(a[1]); settle(a[2]);
  };
  const finish = () => {
    s.done = true; s.shake = 0;
    const p = s.p, n = s.names.filter(Boolean).length, years = Math.round(s.total);
    const old = book.files[p.id];
    book.years += years;
    if (!old || n >= old.names.filter(Boolean).length) book.files[p.id] = { names: s.names, years };
    save();
    speak(p.close, p.stage ? 'stage' : '');
    const dl = el('dl');
    const rows = [['Length of session', `${fmt(years)} years`], ['Places named', s.names.map(x => x || 'unnamed').join(', ')], ['Fee', p.fee], ['Next appointment', p.next]];
    for (const [k, v] of rows) dl.append(el('dt', k), el('dd', v));
    $('talk').append(dl);
    $('tell').textContent = n === 4 ? 'You barely said a word. Well done.' : 'Some of the map is still blank.';
    const note = `Patient: ${p.who}\n` + rows.map(r => r.join(': ')).join('\n');
    showAsks([
      ['Back to the waiting room', () => { location.hash = 'waiting-room'; }],
      ['See them again', () => start(p)],
      ['Copy the case note', e => {
        const b = e.currentTarget;
        Promise.resolve().then(() => navigator.clipboard.writeText(note)).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Couldn’t copy here'; });
      }],
    ]);
  };
  const press = () => { if (!s || !s.open || holding) return; holding = true; $('hush').classList.add('on'); Sound.wake(); };
  function release() {
    if (!holding) return;
    holding = latched = false; $('hush').classList.remove('on'); Sound.wind(0);
    if (s.open) {
      $('years').textContent = `${fmt(s.waited)} years. Hold`;
      if (beat().wait) $('tell').textContent = 'You shifted in your chair. The contours are still unsettled.';
    }
  }
  const tick = now => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(.1, (now - last) / 1000);
    if (now - last < 38) return;
    last = now;
    if (holding && s.open) {
      // Silence starts slowly. Then a century goes by.
      s.held += dt; s.waited = 14 * (Math.exp(s.held * .95) - 1);
      const w = beat().wait;
      $('years').textContent = `${fmt(s.waited)} years`;
      $('hushfill').style.transform = `scaleX(${Math.min(1, s.held / 9)})`;
      Sound.wind(.16, 220 + Math.min(500, s.held * 60));
      if (w && s.waited >= w) { speak(beat().deep, 'deep'); settle(beat().name); }
      else if (!w && s.waited > 900 && !s.nudged) { s.nudged = true; release(); $('tell').textContent = 'The contours are still. They had finished. It was your turn.'; }
    }
    const w = s.open && beat().wait, part = w ? Math.min(1, s.waited / w) / 4 : 0;
    const goal = Math.max(s.goal, s.at / 4 + part);
    sheet.age += (goal - sheet.age) * Math.min(1, dt * 1.6);
    sheet.shake += (s.shake * (holding ? 1.5 : 1) - sheet.shake) * Math.min(1, dt * 4);
    if (calm.matches) { sheet.age = goal; sheet.shake = 0; }
    sheet.draw(now / 1000);
  };
  const start = p => {
    release();
    const r = $('session').style;
    for (const k of ['field', 'text', 'accent']) r.setProperty('--' + k, p[k]);
    s = { p, at: 0, names: [], total: 0, goal: 0, shake: 0 };
    sheet = new Terrain.Sheet($('land'), p, 110);
    $('land').setAttribute('aria-label', `Contour map of the patient: ${p.who}`);
    begin(); cancelAnimationFrame(frame); last = performance.now(); frame = requestAnimationFrame(tick);
  };

  const hush = $('hush');
  // Press and hold, or tap once to begin the silence and again to end it.
  hush.addEventListener('pointerdown', e => {
    if (e.button) return;
    if (latched) { release(); pressed = 0; return; }
    try { hush.setPointerCapture(e.pointerId); } catch {}
    pressed = performance.now(); press();
  });
  const up = () => { if (!pressed) return; if (performance.now() - pressed < 280) latched = holding; else release(); pressed = 0; };
  hush.addEventListener('pointerup', up); hush.addEventListener('pointercancel', () => { pressed = 0; release(); });
  hush.addEventListener('contextmenu', e => e.preventDefault());
  hush.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault(); if (e.repeat) return;
    if (latched) release(); else { pressed = performance.now(); press(); }
  });
  hush.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
  // Screen readers send a bare click, with no press before it.
  hush.addEventListener('click', e => { if (e.detail === 0 && !e.pointerType) { if (holding) release(); else { press(); latched = holding; } } });
  addEventListener('blur', release);
  // Walking out mid-session is noticed.
  const TITLE = document.title;
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { release(); left = Date.now(); if (y) y.quiet = 0; if (s?.open || (y && !y.done)) document.title = 'Still here'; return; }
    document.title = TITLE;
    const n = Math.round((Date.now() - left) / 1000);
    if (left && n > 4 && s?.open) $('tell').textContent = `You left the room for ${n < 120 ? `${n} seconds` : `${Math.round(n / 60)} minutes`}. ${beat().wait ? 'The contours are still unsettled.' : 'The contours are still.'}`;
  });

  const route = () => {
    const at = location.hash.slice(1), p = PATIENTS.find(x => x.id === at);
    const me = at === 'you' && PATIENTS.every(x => book.files[x.id]);
    release(); cancelAnimationFrame(frame); s = y = null; document.title = TITLE;
    $('room').hidden = !!(p || me); $('session').hidden = !(p || me); scrollTo(0, 0);
    if (p) start(p); else if (me) beginYou(); else drawRoom();
  };
  addEventListener('hashchange', route);
  let later = 0;
  addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { if (!$('room').hidden) drawRoom(); }, 120); });
  route();
  document.fonts?.ready.then(() => { if (!$('room').hidden) drawRoom(); });
}
