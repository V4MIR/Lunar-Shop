// Общий проигрыватель лавки. HTMLAudio работает и при запуске через file://.
(() => {
  const songs = [
    ['Музыка/vale.mp3', .78], ['Музыка/windswept.mp3', .55],
    ['Музыка/quiet.mp3', .58], ['Музыка/bard.mp3', .86]
  ];
  let prefs = { master: 70, music: 35, fx: 65 };
  let timer = null;

  // Один плеер на канал. При смене экрана время воспроизведения сохраняется.
  function channel(tracks, bus, intensity) {
    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = 0;
    audio.loop = tracks.length === 1;
    let index = 0, pending = false, blocked = false;
    function load() {
      audio.src = 'Звуки/' + tracks[index][0];
    }
    load();
    audio.addEventListener('ended', () => {
      index = (index + 1) % tracks.length;
      audio.volume = 0;
      load();
      update();
    });
    function update(gesture = false) {
      if (gesture) blocked = false;
      const gain = prefs.master * prefs[bus] / 10000;
      if (document.hidden || !gain) {
        audio.volume = 0;
        if (!audio.paused) audio.pause();
        return;
      }
      const active = Number(intensity());
      if (active && audio.paused && !pending && !blocked && !audio.error) {
        pending = true;
        audio.play().catch(e => {
          if (e.name !== 'AbortError') blocked = true;
        }).finally(() => { pending = false; });
      }
      if (audio.paused || audio.readyState < 2) return;
      const left = audio.duration - audio.currentTime;
      const tail = !audio.loop && left < 1 ? Math.max(0, left) : 1;
      const target = Math.min(1, gain * tracks[index][1] * active * tail);
      audio.volume += (target - audio.volume) * .18;
      if (!active && audio.volume < .002) {
        audio.pause();
        audio.volume = 0;
      }
    }
    return { update, pause: () => { audio.pause(); audio.volume = 0; } };
  }

  // В лаборатории слышен весь стол, выбранный инструмент звучит на переднем плане.
  const tool = (id, working) => () =>
    page === 'lab' && working() ? (labMode === id ? 1 : .25) : 0;
  const channels = [
    channel(songs, 'music', () => true),
    channel([['Окружение/garden-leaves.mp3', .30]], 'fx', () => page === 'garden'),
    channel([['Окружение/fire.mp3', .33]], 'fx', () => !['garden','lab','shop'].includes(page)),
    channel([['Окружение/crickets.wav', .24]], 'fx', () => page === 'shop'),
    channel([['Лаборатория/boiling.mp3', .80]], 'fx', tool('cauldron', () => boiling)),
    channel([['Лаборатория/mortar-knocks.wav', .50]], 'fx', tool('mortar', () => activeGrind)),
    channel([['Лаборатория/distillery-drops.wav', .46]], 'fx', tool('distillery', () => distillBatch))
  ];

  function update(gesture = false) {
    if (timer !== null) channels.forEach(c => c.update(gesture));
  }
  window.shopMusic = {
    start() {
      if (timer === null) timer = setInterval(update, 55);
      update(true);
    },
    levels(settings) {
      prefs = { ...prefs, ...settings };
      update();
    }
  };
  document.addEventListener('visibilitychange', () => update());
  window.addEventListener('pagehide', () => channels.forEach(c => c.pause()));
  window.addEventListener('pageshow', () => update());
})();
