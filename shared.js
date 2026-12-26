// The appointment book, kept in this browser only.
const Book = (() => {
  const KEY = 'fifty-thousand-year-hour';
  const data = { years: 0, files: {} };
  try { Object.assign(data, JSON.parse(localStorage.getItem(KEY))); } catch {}
  return { data, save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} } };
})();

// Every sound is made on the spot. There are no recordings of any patient.
const Sound = (() => {
  let a = null, on = true, noiseBuf, band, windGain, master;
  const wake = () => {
    if (!on) return;
    try {
      if (!a) {
        a = new (window.AudioContext || window.webkitAudioContext)();
        master = a.createGain(); master.connect(a.destination);
        noiseBuf = a.createBuffer(1, a.sampleRate * 4, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0, v = 0; i < d.length; i++) d[i] = (v = v * .97 + (Math.random() * 2 - 1) * .03) * 6;
        const src = a.createBufferSource(), low = a.createOscillator(), lg = a.createGain();
        band = a.createBiquadFilter(); windGain = a.createGain();
        src.buffer = noiseBuf; src.loop = true; band.type = 'bandpass'; band.Q.value = .8;
        low.frequency.value = 55; lg.gain.value = .22; windGain.gain.value = 0;
        src.connect(band).connect(windGain); low.connect(lg).connect(windGain); windGain.connect(master); src.start(); low.start();
      }
      if (a.state === 'suspended') a.resume().catch(() => {});
    } catch { on = false; }
  };
  const wind = (level, pitch = 260) => {
    if (!a) return;
    windGain.gain.setTargetAtTime(level, a.currentTime, .5); band.frequency.setTargetAtTime(pitch, a.currentTime, .4);
  };
  const buttons = document.querySelectorAll('.sound');
  buttons.forEach(b => b.addEventListener('click', () => {
    on = !on; if (on) wake(); if (master) master.gain.value = on ? 1 : 0;
    buttons.forEach(x => { x.textContent = on ? 'Sound on' : 'Sound off'; });
  }));
  return { wake, wind };
})();
