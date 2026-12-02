// 효과음과 배경음. 소리 파일은 assets/sounds/ (출처는 CREDITS.md, 모두 CC0).
//
//   SOUND.play(scene, '이름')   효과음 (같은 소리가 너무 촘촘하면 건너뛴다)
//   SOUND.music(scene, '이름')  배경음 바꾸기 (반복 재생, 부드럽게 넘어감)
//   SOUND.toggleMute()          소리 켜기/끄기 (폰에 기억)
//
// 폰은 화면을 한 번 터치해야 소리가 날 수 있다(브라우저 규칙). Phaser 가 첫 터치 때 소리를 켜고,
// 그 전에 부른 배경음은 켜지는 순간 시작한다.
const SOUND = (() => {
  const DIR = 'assets/sounds/';

  // 효과음: 이름 → [음량(0~1), 같은 소리 사이 최소 간격(ms)]
  // 자주 나는 소리(칼, 화살, 포탄)는 작게, 가끔 나는 소리(합체, 탑 무너짐, 결과)는 크게.
  const SFX = {
    ui_click: [0.5, 40],
    card_pick: [0.8, 40],   // 카드 소리는 원래 작게 녹음돼 있어 조금 크게
    card_drag: [0.55, 40],
    deck_reveal: [0.6, 100],
    deploy: [0.5, 40],
    deploy_scout: [0.55, 40],
    deploy_griffon: [0.6, 40],
    deploy_giant: [0.6, 40],
    invalid: [0.45, 150],
    sword_hit: [0.3, 70],
    arrow_shoot: [0.26, 60],
    arrow_hit: [0.24, 60],
    fire_cast: [0.32, 80],
    fire_boom: [0.42, 80],
    cannon_fire: [0.2, 120],
    cannon_hit: [0.22, 100],
    unit_die: [0.32, 50],
    merge: [0.6, 60],
    merge_max: [0.7, 60],
    tick: [0.4, 300],
    start: [0.6, 500],
    win: [0.7, 500],
    lose: [0.6, 500],
    draw: [0.6, 500],
    tower_down: [0.8, 500],
    // RR-12 전용 효과음 (tools/make_sfx.py 로 합성, CC0)
    coin: [0.55, 45],          // 동전 받기 (여러 개가 날아올 때 겹치지 않게 간격)
    levelup: [0.75, 500],      // 레벨업 팡파르
    new_card: [0.75, 500],     // 새 카드 징글
    new_arena: [0.8, 500],     // 새 아레나 징글
    ui_soft: [0.6, 40],        // 버튼 누름 (부드러운 퐁)
    tower_wake: [0.7, 400],    // 본진 탑 깨어남
    double_energy: [0.7, 800], // 에너지 2배 시작
    overtime: [0.8, 800],      // 연장전 시작
  };
  // 배경음: 이름 → 음량. 효과음이 묻히지 않게 낮게.
  const MUSIC = { music_menu: 0.32, music_battle: 0.26 };

  const last = {};
  let current = null; // 지금 나오는 배경음 { key, snd }

  // 화면(장면)이 바뀌어도 끊기지 않게, 장면과 상관없는 타이머로 음량을 서서히 바꾼다
  function fadeTo(snd, target, ms, done) {
    const from = snd.volume;
    const t0 = performance.now();
    const id = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      if (!snd.manager) { clearInterval(id); return; } // 이미 없어진 소리
      snd.setVolume(from + (target - from) * k);
      if (k >= 1) { clearInterval(id); if (done) done(); }
    }, 30);
  }
  let wanted = null;  // 틀고 싶은 배경음 (파일을 받는 중이거나 첫 터치 전이면 기다림)

  function preload(scene) {
    Object.keys(SFX).forEach((k) => scene.load.audio(k, DIR + k + '.mp3'));
  }

  // 배경음은 용량이 커서(약 1.5MB) 처음 로딩을 막지 않게 시작 화면이 뜬 뒤 따로 받는다.
  // ogg 는 끊김 없이 반복되고, ogg 를 못 쓰는 브라우저(옛 아이폰)는 mp3 를 쓴다.
  function ensureMusic(scene) {
    const missing = Object.keys(MUSIC).filter((k) => !scene.cache.audio.exists(k));
    if (!missing.length) return;
    missing.forEach((k) => scene.load.audio(k, [DIR + k + '.ogg', DIR + k + '.mp3']));
    scene.load.once('complete', () => { if (wanted) music(scene, wanted); });
    scene.load.start();
  }

  function muted() {
    return !!SETTINGS.get('muted', false);
  }

  function play(scene, key, volMul = 1) {
    if (muted() || !scene || !scene.cache.audio.exists(key)) return;
    const [vol, gap] = SFX[key] || [0.5, 50];
    const now = performance.now();
    if (last[key] && now - last[key] < gap) return; // 같은 소리가 겹겹이 쌓이지 않게
    last[key] = now;
    scene.sound.play(key, { volume: vol * volMul });
  }

  function music(scene, key) {
    wanted = key;
    if (current && current.key === key && current.snd.isPlaying) return;
    if (!scene.cache.audio.exists(key)) return; // 아직 받는 중: 다 받으면 ensureMusic 이 다시 부른다
    const mgr = scene.sound;
    const start = () => {
      if (wanted !== key) return;
      if (current && current.key === key && current.snd.isPlaying) return;
      if (current) {
        const old = current.snd;
        fadeTo(old, 0, 400, () => old.destroy());
      }
      const snd = mgr.add(key, { loop: true, volume: 0 });
      snd.play();
      fadeTo(snd, MUSIC[key] || 0.3, 700);
      current = { key, snd };
    };
    if (mgr.locked) mgr.once('unlocked', start); // 폰: 첫 터치 뒤에 시작
    else start();
  }

  function stopMusic(scene) {
    wanted = null;
    if (!current) return;
    const old = current.snd;
    current = null;
    fadeTo(old, 0, 500, () => old.destroy());
  }

  function applyMute(game) {
    game.sound.mute = muted();
  }

  function toggleMute(scene) {
    SETTINGS.set('muted', !muted());
    applyMute(scene.game);
    return muted();
  }

  // 화면 오른쪽 위 소리 켜기/끄기 버튼
  function addMuteButton(scene, x, y, depth = 3500) {
    const t = scene.add.text(x, y, muted() ? '🔇' : '🔊', { fontSize: '38px', padding: { x: 8, y: 6 } }).setOrigin(0.5).setDepth(depth);
    t.setInteractive({ useHandCursor: true });
    t.on('pointerup', () => {
      const m = toggleMute(scene);
      t.setText(m ? '🔇' : '🔊');
      if (!m) play(scene, 'ui_click');
    });
    return t;
  }

  // 아이폰: 다른 앱에 갔다 오거나 전화가 오면 소리가 '중단됨' 상태로 멈춰서 저절로 돌아오지 않는다.
  // 화면으로 돌아오거나 터치할 때 다시 켠다. (안드로이드에서도 해가 없다)
  function installResume(game) {
    const ctx = game.sound && game.sound.context;
    if (!ctx || !ctx.resume) return;
    const kick = () => {
      if (game.sound.locked || document.hidden) return;
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    };
    ['pointerdown', 'touchend', 'keydown'].forEach((e) => document.addEventListener(e, kick, true));
    document.addEventListener('visibilitychange', kick);
  }

  return { preload, ensureMusic, play, music, stopMusic, applyMute, toggleMute, addMuteButton, muted, installResume };
})();
