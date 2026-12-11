import { renderGame } from './renderer';
import { sound } from './sound';
import { getBestScore, loadAutoFirePref, saveAutoFirePref } from './storage';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BannerNotice,
  Boss,
  Bullet,
  DIFFICULTIES,
  DifficultyConfig,
  DifficultyId,
  Enemy,
  EnemyType,
  FloatingText,
  HudSnapshot,
  Particle,
  Player,
  PowerUp,
  PowerUpType,
  SHIPS,
  ShipConfig,
  ShipId,
  Shockwave,
  Star,
} from './types';

export interface GameOverStats {
  score: number;
  wave: number;
  kills: number;
  maxCombo: number;
  grazes: number;
  shipId: ShipId;
  difficulty: DifficultyId;
}

interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (stats: GameOverStats) => void;
  onPauseToggle: () => void;
}

const BOSS_NAMES = [
  '아이언 팔랑크스',
  '크림슨 뱅가드',
  '오비탈 드레드노트',
  '스톰 리바이어던',
];

const COMBO_DURATION = 4.2;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ship: ShipConfig;
  private diff: DifficultyConfig;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private running = false;
  private paused = false;
  private destroyed = false;

  private time = 0;
  private scrollY = 0;
  private nextId = 1;

  // Juice
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private reducedMotion = false;

  // Entities
  private stars: Star[] = [];
  private player: Player;
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private boss: Boss | null = null;
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];
  private banner: BannerNotice | null = null;

  // Score & Wave Director
  private score = 0;
  private highScore = getBestScore();
  private wave = 1;
  private waveSpawnQueue: Array<{ delay: number; spawn: () => void }> = [];
  private waveTimer = 0;
  private waveIntermission = 0;
  private waveBossSpawned = false;

  private combo = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private kills = 0;
  private grazes = 0;
  private hudSyncTimer = 0;

  // Input state
  private keys = new Set<string>();
  private autoFire = loadAutoFirePref();
  private pointerActive = false;
  private pointerTargetX = ARENA_WIDTH / 2;
  private pointerTargetY = ARENA_HEIGHT - 110;
  private pointerFiring = false;

  // Backdrop artwork
  private backdropImage: HTMLImageElement | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    shipId: ShipId,
    difficultyId: DifficultyId,
    callbacks: EngineCallbacks,
    backdropSrc?: string
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = context;
    this.ship = SHIPS[shipId];
    this.diff = DIFFICULTIES[difficultyId];
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    if (backdropSrc) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = backdropSrc;
      this.backdropImage = img;
    }

    this.player = this.createInitialPlayer();
    this.initStars();
    this.setupCanvasScaling();
    this.bindInputs();
    this.startWave(1);
    this.emitHud();
  }

  private createInitialPlayer(): Player {
    return {
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT - 105,
      vx: 0,
      vy: 0,
      radius: 4.5,
      hp: this.diff.maxHp,
      maxHp: this.diff.maxHp,
      shield: 1,
      weaponLevel: 1,
      bombs: this.diff.startBombs,
      maxBombs: 5,
      invulnTimer: 1.4,
      fireCooldown: 0,
      missileCooldown: 0,
      overdriveTimer: 0,
      focusing: false,
      bankAngle: 0,
      hitFlash: 0,
    };
  }

  private initStars(): void {
    this.stars = [];
    const tints = ['#F8FAFC', '#CBD5E1', '#94A3B8', '#FDE68A', '#BAE6FD'];
    for (let i = 0; i < 95; i++) {
      const layer = i < 55 ? 0 : i < 82 ? 1 : 2;
      this.stars.push({
        x: Math.random() * ARENA_WIDTH,
        y: Math.random() * ARENA_HEIGHT,
        speed: layer === 0 ? 34 : layer === 1 ? 82 : 165,
        size: layer === 0 ? 1.2 : layer === 1 ? 1.8 : 2.3,
        alpha: layer === 0 ? 0.35 : layer === 1 ? 0.6 : 0.85,
        tint: tints[Math.floor(Math.random() * tints.length)],
      });
    }
  }

  private setupCanvasScaling(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = ARENA_WIDTH * dpr;
    this.canvas.height = ARENA_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---- Public Lifecycle Controls ----

  public start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.paused = false;
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused && this.running) {
      this.lastFrameTime = performance.now();
    }
  }

  public toggleAutoFire(): boolean {
    this.autoFire = !this.autoFire;
    saveAutoFirePref(this.autoFire);
    sound.playClick();
    this.emitHud();
    return this.autoFire;
  }

  public triggerBomb(): void {
    if (this.paused || !this.running || this.player.hp <= 0) return;
    if (this.player.bombs <= 0) return;

    sound.unlock();
    this.player.bombs -= 1;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 2.2);
    sound.playBomb();

    this.flashAlpha = 0.55;
    this.addShake(11, 0.45);

    this.shockwaves.push({
      x: this.player.x,
      y: this.player.y,
      radius: 16,
      maxRadius: 680,
      alpha: 0.95,
      color: '#F59E0B',
    });

    // Clear all enemy bullets into score sparks
    let cleared = 0;
    this.bullets = this.bullets.filter((b) => {
      if (!b.fromPlayer) {
        cleared++;
        this.spawnParticles(b.x, b.y, '#FDE68A', 3, 95);
        return false;
      }
      return true;
    });

    if (cleared > 0) {
      this.addScore(cleared * 25, false);
    }

    // Massive AoE damage to enemies
    for (const enemy of this.enemies) {
      enemy.hp -= 120;
      enemy.hitFlash = 0.18;
    }

    // Heavy damage to boss
    if (this.boss && !this.boss.entering && !this.boss.dying) {
      this.boss.hp -= 240;
      this.boss.hitFlash = 0.2;
    }

    this.addFloatingText(this.player.x, this.player.y - 34, '노바 폭탄!', '#FDE68A', 1.25);
    this.emitHud();
  }

  public destroy(): void {
    this.destroyed = true;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindInputs();
  }

  // ---- Input Handling ----

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
      e.preventDefault();
    }

    sound.unlock();

    if (code === 'KeyP' || code === 'Escape') {
      if (this.player.hp > 0) {
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if ((code === 'KeyX' || code === 'KeyE') && !e.repeat) {
      this.triggerBomb();
      return;
    }

    // Using keyboard disables pointer drag follow
    if (
      [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
      ].includes(code)
    ) {
      this.pointerActive = false;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.pointerActive = false;
    this.pointerFiring = false;
  };

  private getCanvasPoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * ARENA_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * ARENA_HEIGHT;
    return {
      x: Math.max(22, Math.min(ARENA_WIDTH - 22, x)),
      y: Math.max(36, Math.min(ARENA_HEIGHT - 28, y)),
    };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    sound.unlock();
    if (e.button === 2) {
      e.preventDefault();
      this.triggerBomb();
      return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    const pt = this.getCanvasPoint(e.clientX, e.clientY);
    this.pointerActive = true;
    this.pointerFiring = true;
    this.pointerTargetX = pt.x;
    this.pointerTargetY = e.pointerType === 'touch' ? Math.max(36, pt.y - 44) : pt.y;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    const pt = this.getCanvasPoint(e.clientX, e.clientY);
    this.pointerTargetX = pt.x;
    this.pointerTargetY = e.pointerType === 'touch' ? Math.max(36, pt.y - 44) : pt.y;
  };

  private handlePointerUp = (): void => {
    this.pointerActive = false;
    this.pointerFiring = false;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private bindInputs(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindInputs(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  // ---- Main Loop ----

  private loop = (now: number): void => {
    if (!this.running || this.destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (!this.paused) {
      this.update(dt);
    }

    const shakeMag =
      !this.reducedMotion && this.shakeTimer > 0
        ? this.shakeIntensity * (this.shakeTimer / 0.35)
        : 0;
    const shakeX = shakeMag ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag ? (Math.random() * 2 - 1) * shakeMag : 0;

    renderGame(this.ctx, {
      time: this.time,
      scrollY: this.scrollY,
      shakeX,
      shakeY,
      flashAlpha: this.flashAlpha,
      stars: this.stars,
      player: this.player,
      ship: this.ship,
      bullets: this.bullets,
      enemies: this.enemies,
      boss: this.boss,
      powerUps: this.powerUps,
      particles: this.particles,
      shockwaves: this.shockwaves,
      floatingTexts: this.floatingTexts,
      banner: this.banner,
      backdropImage: this.backdropImage,
    });

    this.rafId = requestAnimationFrame(this.loop);
  };

  // ---- Simulation Update ----

  private update(dt: number): void {
    this.time += dt;
    this.scrollY += dt * 78;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);
    if (this.banner && this.banner.timer > 0) {
      this.banner.timer = Math.max(0, this.banner.timer - dt);
    }

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    // Stars
    for (const s of this.stars) {
      s.y += s.speed * dt;
      if (s.y > ARENA_HEIGHT + 4) {
        s.y = -4;
        s.x = Math.random() * ARENA_WIDTH;
      }
    }

    this.updateWaveDirector(dt);
    this.updatePlayer(dt);
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updatePowerUps(dt);
    this.updateParticles(dt);
    this.handleCollisions();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.06) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.hp <= 0) return;

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.overdriveTimer > 0) p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);

    p.focusing = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const moveSpeed = p.focusing ? this.ship.focusSpeed : this.ship.speed;

    let ix = 0;
    let iy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) ix -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) ix += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) iy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      p.vx = (ix / len) * moveSpeed;
      p.vy = (iy / len) * moveSpeed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else if (this.pointerActive) {
      const dx = this.pointerTargetX - p.x;
      const dy = this.pointerTargetY - p.y;
      const followRate = Math.min(1, dt * 20);
      p.vx = (dx * followRate) / dt;
      p.vy = (dy * followRate) / dt;
      p.x += dx * followRate;
      p.y += dy * followRate;
    } else {
      p.vx *= 0.7;
      p.vy *= 0.7;
    }

    p.x = Math.max(22, Math.min(ARENA_WIDTH - 22, p.x));
    p.y = Math.max(44, Math.min(ARENA_HEIGHT - 28, p.y));

    const targetBank = Math.max(-1, Math.min(1, p.vx / 280));
    p.bankAngle += (targetBank - p.bankAngle) * Math.min(1, dt * 14);

    // Firing
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.missileCooldown = Math.max(0, p.missileCooldown - dt);

    const wantsFire = this.autoFire || this.keys.has('Space') || this.pointerFiring;
    if (wantsFire && p.fireCooldown <= 0) {
      const rateBonus = p.overdriveTimer > 0 ? 0.72 : 1;
      p.fireCooldown = this.ship.fireInterval * rateBonus;
      this.firePlayerWeapons();
    }
  }

  private firePlayerWeapons(): void {
    const p = this.player;
    const lvl = p.weaponLevel;
    const dmgBase = 11 * this.ship.damageMultiplier * (p.overdriveTimer > 0 ? 1.25 : 1);
    const speed = -760;

    const addShot = (
      ox: number,
      oy: number,
      vx: number,
      vy: number,
      damage: number,
      kind: Bullet['kind'],
      color: string
    ) => {
      this.bullets.push({
        id: this.nextId++,
        x: p.x + ox,
        y: p.y + oy,
        vx,
        vy,
        radius: kind === 'plasma' ? 6 : 4,
        damage,
        fromPlayer: true,
        kind,
        color,
        age: 0,
      });
    };

    if (this.ship.id === 'storm') {
      // Heavy twin plasma core
      addShot(-8, -16, 0, speed, dmgBase * 1.05, 'plasma', '#F97316');
      addShot(8, -16, 0, speed, dmgBase * 1.05, 'plasma', '#F97316');
      if (lvl >= 2) {
        addShot(0, -22, 0, speed * 1.08, dmgBase * 1.15, 'plasma', '#F59E0B');
      }
      if (lvl >= 3) {
        addShot(-17, -6, -65, speed * 0.96, dmgBase * 0.8, 'vulcan', '#FBBF24');
        addShot(17, -6, 65, speed * 0.96, dmgBase * 0.8, 'vulcan', '#FBBF24');
      }
      if (lvl >= 4) {
        addShot(-22, 0, -140, speed * 0.92, dmgBase * 0.75, 'vulcan', '#F59E0B');
        addShot(22, 0, 140, speed * 0.92, dmgBase * 0.75, 'vulcan', '#F59E0B');
      }
      if (lvl >= 5 && p.missileCooldown <= 0) {
        p.missileCooldown = 0.42;
        this.spawnHomingMissile(-16, -2, dmgBase * 1.9);
        this.spawnHomingMissile(16, -2, dmgBase * 1.9);
      }
      sound.playShoot(0.86);
    } else if (this.ship.id === 'mirage') {
      // Rapid fire + early homing micro-missiles
      addShot(-6, -18, 0, speed * 1.08, dmgBase * 0.9, 'vulcan', '#38BDF8');
      addShot(6, -18, 0, speed * 1.08, dmgBase * 0.9, 'vulcan', '#38BDF8');
      if (lvl >= 2) {
        addShot(-14, -8, -80, speed, dmgBase * 0.72, 'vulcan', '#7DD3FC');
        addShot(14, -8, 80, speed, dmgBase * 0.72, 'vulcan', '#7DD3FC');
      }
      if (lvl >= 3 && p.missileCooldown <= 0) {
        p.missileCooldown = lvl >= 5 ? 0.34 : 0.48;
        this.spawnHomingMissile(-15, 0, dmgBase * 1.4);
        this.spawnHomingMissile(15, 0, dmgBase * 1.4);
      }
      if (lvl >= 4) {
        addShot(0, -24, 0, speed * 1.15, dmgBase * 1.05, 'plasma', '#38BDF8');
      }
      if (lvl >= 5) {
        addShot(-20, -2, -165, speed * 0.95, dmgBase * 0.75, 'vulcan', '#38BDF8');
        addShot(20, -2, 165, speed * 0.95, dmgBase * 0.75, 'vulcan', '#38BDF8');
      }
      sound.playShoot(1.18);
    } else {
      // Falcon Mk-II: balanced wide spread + central lance
      if (lvl === 1) {
        addShot(-7, -16, 0, speed, dmgBase, 'vulcan', '#F59E0B');
        addShot(7, -16, 0, speed, dmgBase, 'vulcan', '#F59E0B');
      } else {
        addShot(0, -22, 0, speed * 1.06, dmgBase * 1.12, 'plasma', '#F59E0B');
        addShot(-11, -12, -55, speed, dmgBase * 0.9, 'vulcan', '#FBBF24');
        addShot(11, -12, 55, speed, dmgBase * 0.9, 'vulcan', '#FBBF24');
      }
      if (lvl >= 3) {
        addShot(-17, -4, -130, speed * 0.96, dmgBase * 0.82, 'vulcan', '#FBBF24');
        addShot(17, -4, 130, speed * 0.96, dmgBase * 0.82, 'vulcan', '#FBBF24');
      }
      if (lvl >= 4) {
        addShot(-9, -18, 0, speed * 1.04, dmgBase * 0.85, 'vulcan', '#FDE68A');
        addShot(9, -18, 0, speed * 1.04, dmgBase * 0.85, 'vulcan', '#FDE68A');
      }
      if (lvl >= 5 && p.missileCooldown <= 0) {
        p.missileCooldown = 0.46;
        this.spawnHomingMissile(-16, 2, dmgBase * 1.65);
        this.spawnHomingMissile(16, 2, dmgBase * 1.65);
      }
      sound.playShoot(1.0);
    }
  }

  private spawnHomingMissile(ox: number, oy: number, damage: number): void {
    this.bullets.push({
      id: this.nextId++,
      x: this.player.x + ox,
      y: this.player.y + oy,
      vx: ox < 0 ? -90 : 90,
      vy: -360,
      radius: 5,
      damage,
      fromPlayer: true,
      kind: 'missile',
      color: '#F59E0B',
      homing: true,
      age: 0,
    });
  }

  private updateBullets(dt: number): void {
    for (const b of this.bullets) {
      b.age += dt;
      if (b.homing && b.fromPlayer) {
        const target = this.findNearestHostile(b.x, b.y);
        if (target) {
          const desiredAngle = Math.atan2(target.y - b.y, target.x - b.x);
          const curSpeed = Math.min(640, Math.hypot(b.vx, b.vy) + 420 * dt);
          const curAngle = Math.atan2(b.vy, b.vx);
          let diff = desiredAngle - curAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const nextAngle = curAngle + Math.max(-7.5 * dt, Math.min(7.5 * dt, diff));
          b.vx = Math.cos(nextAngle) * curSpeed;
          b.vy = Math.sin(nextAngle) * curSpeed;
        }
        if (Math.random() < 0.45) {
          this.particles.push({
            x: b.x,
            y: b.y + 4,
            vx: (Math.random() - 0.5) * 20,
            vy: 40,
            size: 2.2,
            alpha: 0.45,
            decay: 2.4,
            color: '#94A3B8',
            kind: 'smoke',
          });
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }

    this.bullets = this.bullets.filter(
      (b) =>
        b.x > -40 &&
        b.x < ARENA_WIDTH + 40 &&
        b.y > -50 &&
        b.y < ARENA_HEIGHT + 50
    );
  }

  private findNearestHostile(x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;

    for (const e of this.enemies) {
      if (e.y < -10) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (this.boss && !this.boss.dying) {
      const d = Math.hypot(this.boss.x - x, this.boss.y - y);
      if (d < bestDist) {
        best = this.boss;
      }
    }
    return best;
  }

  // ---- Wave Director ----

  private startWave(waveNum: number): void {
    this.wave = waveNum;
    this.waveTimer = 0;
    this.waveSpawnQueue = [];
    this.waveBossSpawned = false;

    const isBossWave = waveNum % 3 === 0;

    this.showBanner(
      isBossWave ? `웨이브 ${waveNum} · 보스 출현 구역` : `웨이브 ${waveNum}`,
      isBossWave ? '호위 편대를 돌파하고 대형 기함을 격파하세요' : '적 편대가 궤도 상공으로 진입합니다',
      isBossWave ? 'warning' : 'neutral',
      2.3
    );

    const intensity = 1 + (waveNum - 1) * 0.16;

    // Schedule curated enemy formations
    const squadCount = isBossWave ? 3 : 5 + Math.min(4, Math.floor(waveNum / 2));
    let cursor = 1.1;

    for (let s = 0; s < squadCount; s++) {
      const pattern = (waveNum + s) % 5;
      const capturedCursor = cursor;

      if (pattern === 0) {
        // V-formation scouts
        const centerX = 110 + Math.random() * (ARENA_WIDTH - 220);
        for (let i = 0; i < 5; i++) {
          const offset = i - 2;
          this.waveSpawnQueue.push({
            delay: capturedCursor + Math.abs(offset) * 0.16,
            spawn: () =>
              this.spawnEnemy(
                'scout',
                Math.max(40, Math.min(ARENA_WIDTH - 40, centerX + offset * 48)),
                -26,
                offset * 12,
                145 + waveNum * 6
              ),
          });
        }
        cursor += Math.max(1.8, 2.8 / Math.sqrt(intensity));
      } else if (pattern === 1) {
        // Twin interceptors flanking
        this.waveSpawnQueue.push({
          delay: capturedCursor,
          spawn: () => {
            this.spawnEnemy('interceptor', 110, -30, 32, 95);
            this.spawnEnemy('interceptor', ARENA_WIDTH - 110, -30, -32, 95);
          },
        });
        if (waveNum >= 2) {
          this.waveSpawnQueue.push({
            delay: capturedCursor + 0.5,
            spawn: () => this.spawnEnemy('interceptor', ARENA_WIDTH / 2, -30, 0, 88),
          });
        }
        cursor += Math.max(2.1, 3.1 / Math.sqrt(intensity));
      } else if (pattern === 2) {
        // Heavy gunship + scout escorts
        const hx = 140 + Math.random() * (ARENA_WIDTH - 280);
        this.waveSpawnQueue.push({
          delay: capturedCursor,
          spawn: () => {
            this.spawnEnemy('heavy', hx, -40, 0, 58);
            this.spawnEnemy('scout', Math.max(45, hx - 70), -60, 0, 125);
            this.spawnEnemy('scout', Math.min(ARENA_WIDTH - 45, hx + 70), -60, 0, 125);
          },
        });
        cursor += Math.max(2.4, 3.4 / Math.sqrt(intensity));
      } else if (pattern === 3) {
        // Precision Snipers
        this.waveSpawnQueue.push({
          delay: capturedCursor,
          spawn: () => {
            this.spawnEnemy('sniper', 95 + Math.random() * 110, -30, 0, 72);
            this.spawnEnemy('sniper', ARENA_WIDTH - 95 - Math.random() * 110, -30, 0, 72);
          },
        });
        cursor += Math.max(2.1, 3.1 / Math.sqrt(intensity));
      } else {
        // Carrier + flanking scouts
        this.waveSpawnQueue.push({
          delay: capturedCursor,
          spawn: () => {
            this.spawnEnemy('carrier', ARENA_WIDTH / 2 + (Math.random() - 0.5) * 180, -45, 0, 46);
            this.spawnEnemy('interceptor', 90, -30, 20, 95);
            this.spawnEnemy('interceptor', ARENA_WIDTH - 90, -30, -20, 95);
          },
        });
        cursor += Math.max(2.6, 3.8 / Math.sqrt(intensity));
      }
    }

    this.waveSpawnQueue.sort((a, b) => a.delay - b.delay);
    this.emitHud();
  }

  private updateWaveDirector(dt: number): void {
    if (this.player.hp <= 0) return;

    if (this.waveIntermission > 0) {
      this.waveIntermission -= dt;
      if (this.waveIntermission <= 0) {
        this.startWave(this.wave + 1);
      }
      return;
    }

    this.waveTimer += dt;
    while (
      this.waveSpawnQueue.length > 0 &&
      this.waveSpawnQueue[0].delay <= this.waveTimer
    ) {
      const next = this.waveSpawnQueue.shift()!;
      next.spawn();
    }

    // Spawn boss after escort queue finishes on boss waves
    const isBossWave = this.wave % 3 === 0;
    if (
      isBossWave &&
      !this.waveBossSpawned &&
      this.waveSpawnQueue.length === 0 &&
      this.enemies.length <= 1
    ) {
      this.waveBossSpawned = true;
      this.spawnBoss();
      return;
    }

    // Wave clear check
    if (
      this.waveSpawnQueue.length === 0 &&
      this.enemies.length === 0 &&
      !this.boss
    ) {
      sound.playWaveClear();
      const waveBonus = 500 * this.wave;
      this.addScore(waveBonus, false);
      this.showBanner(
        `웨이브 ${this.wave} 클리어`,
        `클리어 보너스 +${waveBonus.toLocaleString()}점`,
        'clear',
        2.1
      );
      this.waveIntermission = 2.4;
      this.emitHud();
    }
  }

  private spawnEnemy(
    type: EnemyType,
    x: number,
    y: number,
    vx: number,
    vy: number
  ): void {
    const waveScale = 1 + (this.wave - 1) * 0.14;
    const hpMult = this.diff.enemyHpMult * waveScale;

    const specs: Record<
      EnemyType,
      { hp: number; radius: number; score: number; fireTimer: number }
    > = {
      scout: { hp: 20, radius: 14, score: 120, fireTimer: 1.5 + Math.random() },
      interceptor: { hp: 48, radius: 17, score: 260, fireTimer: 1.1 + Math.random() * 0.5 },
      heavy: { hp: 145, radius: 24, score: 620, fireTimer: 1.25 },
      sniper: { hp: 62, radius: 17, score: 360, fireTimer: 1.3 },
      carrier: { hp: 195, radius: 28, score: 850, fireTimer: 1.7 },
    };

    const s = specs[type];
    const hp = Math.round(s.hp * hpMult);

    this.enemies.push({
      id: this.nextId++,
      type,
      x,
      y,
      vx,
      vy,
      radius: s.radius,
      hp,
      maxHp: hp,
      scoreValue: s.score,
      age: 0,
      fireTimer: s.fireTimer / this.diff.enemyFireRateMult,
      phaseOffset: Math.random() * Math.PI * 2,
      hitFlash: 0,
    });
  }

  private spawnBoss(): void {
    const bossIndex = Math.floor(this.wave / 3) - 1;
    const name = BOSS_NAMES[bossIndex % BOSS_NAMES.length];
    const maxHp = Math.round(
      (1350 + bossIndex * 720) * this.diff.enemyHpMult
    );

    this.boss = {
      name,
      wave: this.wave,
      x: ARENA_WIDTH / 2,
      y: -90,
      targetY: 132,
      vx: 86,
      radius: 52,
      hp: maxHp,
      maxHp,
      phase: 1,
      age: 0,
      attackTimer: 1.3,
      subTimer: 0,
      spiralAngle: 0,
      hitFlash: 0,
      entering: true,
      dying: false,
      deathTimer: 0,
    };

    sound.playBossWarning();
    this.showBanner(`경고 · ${name}`, '대형 보스가 전장에 진입했습니다', 'warning', 2.8);
    this.emitHud();
  }

  private updateEnemies(dt: number): void {
    const bSpeed = this.diff.bulletSpeedMult;
    const fRate = this.diff.enemyFireRateMult;

    for (const e of this.enemies) {
      e.age += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Movement patterns
      if (e.type === 'scout') {
        e.x += (e.vx + Math.sin(e.age * 4 + e.phaseOffset) * 75) * dt;
        e.y += e.vy * dt;
      } else if (e.type === 'interceptor') {
        if (e.y < 190) {
          e.y += e.vy * dt;
          e.x += e.vx * dt;
        } else {
          e.x += Math.sin(e.age * 2.5 + e.phaseOffset) * 115 * dt;
          e.y += 42 * dt;
        }
      } else if (e.type === 'heavy') {
        if (e.y < 145) {
          e.y += e.vy * dt;
        } else {
          e.x += Math.sin(e.age * 1.4 + e.phaseOffset) * 65 * dt;
          e.y += 18 * dt;
        }
      } else if (e.type === 'sniper') {
        if (e.y < 130) {
          e.y += e.vy * dt;
        } else {
          e.y += 12 * dt;
        }
      } else {
        if (e.y < 120) {
          e.y += e.vy * dt;
        } else {
          e.x += Math.cos(e.age * 1.1 + e.phaseOffset) * 58 * dt;
          e.y += 12 * dt;
        }
      }

      e.x = Math.max(28, Math.min(ARENA_WIDTH - 28, e.x));

      // Attack AI
      if (e.y > 20 && e.y < ARENA_HEIGHT - 160 && this.player.hp > 0) {
        if (e.type === 'sniper' && e.telegraphTimer && e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0 && e.aimAngle !== undefined) {
            this.fireEnemyBullet(
              e.x,
              e.y + 16,
              e.aimAngle,
              370 * bSpeed,
              'enemy_lance'
            );
            e.fireTimer = 2.3 / fRate;
          }
          continue;
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          const aim = Math.atan2(this.player.y - e.y, this.player.x - e.x);

          if (e.type === 'scout') {
            this.fireEnemyBullet(e.x, e.y + 12, aim, 210 * bSpeed, 'enemy_orb');
            e.fireTimer = (2.1 + Math.random() * 0.7) / fRate;
          } else if (e.type === 'interceptor') {
            this.fireEnemyBullet(e.x, e.y + 14, aim - 0.14, 235 * bSpeed, 'enemy_orb');
            this.fireEnemyBullet(e.x, e.y + 14, aim + 0.14, 235 * bSpeed, 'enemy_orb');
            e.fireTimer = 1.65 / fRate;
          } else if (e.type === 'heavy') {
            for (let i = -2; i <= 2; i++) {
              this.fireEnemyBullet(
                e.x,
                e.y + 18,
                aim + i * 0.22,
                195 * bSpeed,
                'enemy_heavy'
              );
            }
            e.fireTimer = 2.15 / fRate;
          } else if (e.type === 'sniper') {
            e.aimAngle = aim;
            e.telegraphTimer = 0.65;
          } else if (e.type === 'carrier') {
            for (let i = 0; i < 8; i++) {
              const ang = (Math.PI * 2 * i) / 8 + e.age;
              this.fireEnemyBullet(e.x, e.y + 10, ang, 175 * bSpeed, 'enemy_orb');
            }
            if (this.enemies.length < 10) {
              this.spawnEnemy('scout', e.x - 24, e.y + 16, -45, 130);
              this.spawnEnemy('scout', e.x + 24, e.y + 16, 45, 130);
            }
            e.fireTimer = 2.8 / fRate;
          }
        }
      }
    }

    // Handle defeated enemies & offscreen cleanup
    const survivors: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        this.handleEnemyKilled(e);
      } else if (e.y < ARENA_HEIGHT + 65) {
        survivors.push(e);
      }
    }
    this.enemies = survivors;
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;

    b.age += dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

    if (b.dying) {
      b.deathTimer -= dt;
      if (Math.random() < 0.45) {
        const ox = (Math.random() - 0.5) * 140;
        const oy = (Math.random() - 0.5) * 65;
        this.spawnExplosion(b.x + ox, b.y + oy, true);
        sound.playExplosion(false);
      }
      if (b.deathTimer <= 0) {
        this.finalizeBossDeath(b);
      }
      return;
    }

    if (b.hp <= 0) {
      b.hp = 0;
      b.dying = true;
      b.deathTimer = 1.65;
      // Clear enemy bullets on boss kill
      this.bullets = this.bullets.filter((bl) => bl.fromPlayer);
      this.addShake(12, 0.7);
      sound.playExplosion(true);
      this.emitHud();
      return;
    }

    // Entrance glide
    if (b.entering) {
      b.y += (b.targetY - b.y) * Math.min(1, dt * 2.8);
      if (Math.abs(b.y - b.targetY) < 2) {
        b.y = b.targetY;
        b.entering = false;
      }
      return;
    }

    // Phase transitions
    const hpRatio = b.hp / b.maxHp;
    const nextPhase: 1 | 2 | 3 = hpRatio > 0.66 ? 1 : hpRatio > 0.33 ? 2 : 3;
    if (nextPhase !== b.phase) {
      b.phase = nextPhase;
      this.shockwaves.push({
        x: b.x,
        y: b.y,
        radius: 20,
        maxRadius: 220,
        alpha: 0.85,
        color: '#EF4444',
      });
      this.addShake(7, 0.3);
      sound.playExplosion(false);
      this.addFloatingText(b.x, b.y - 45, `페이즈 ${b.phase}`, '#FDE68A', 1.25);
      // Drop a helpful powerup on phase break
      this.spawnPowerUp(b.x, b.y + 20, b.phase === 2 ? 'power' : 'shield');
    }

    // Horizontal patrol + subtle vertical hover
    const speedFactor = b.phase === 1 ? 1 : b.phase === 2 ? 1.3 : 1.55;
    b.x += b.vx * speedFactor * dt;
    if (b.x < 118) {
      b.x = 118;
      b.vx = Math.abs(b.vx);
    } else if (b.x > ARENA_WIDTH - 118) {
      b.x = ARENA_WIDTH - 118;
      b.vx = -Math.abs(b.vx);
    }
    b.y = b.targetY + Math.sin(b.age * 1.9) * 14;

    if (this.player.hp <= 0) return;

    const bSpeed = this.diff.bulletSpeedMult;
    const fRate = this.diff.enemyFireRateMult;

    b.attackTimer -= dt;
    b.subTimer -= dt;

    if (b.phase === 1) {
      // Aimed wing cannon fans + center burst
      if (b.attackTimer <= 0) {
        const aimL = Math.atan2(this.player.y - (b.y + 22), this.player.x - (b.x - 67));
        const aimR = Math.atan2(this.player.y - (b.y + 22), this.player.x - (b.x + 67));
        for (let i = -1; i <= 1; i++) {
          this.fireEnemyBullet(b.x - 67, b.y + 24, aimL + i * 0.18, 225 * bSpeed, 'enemy_orb');
          this.fireEnemyBullet(b.x + 67, b.y + 24, aimR + i * 0.18, 225 * bSpeed, 'enemy_orb');
        }
        b.attackTimer = 1.25 / fRate;
      }
      if (b.subTimer <= 0) {
        const aimC = Math.atan2(this.player.y - b.y, this.player.x - b.x);
        this.fireEnemyBullet(b.x, b.y + 28, aimC, 290 * bSpeed, 'enemy_lance');
        b.subTimer = 2.0 / fRate;
      }
    } else if (b.phase === 2) {
      // Rotating spiral barrage + side fans
      if (b.attackTimer <= 0) {
        b.spiralAngle += 0.34;
        const arms = 6;
        for (let i = 0; i < arms; i++) {
          const ang = b.spiralAngle + (Math.PI * 2 * i) / arms;
          this.fireEnemyBullet(b.x, b.y + 8, ang, 195 * bSpeed, 'enemy_orb');
        }
        b.attackTimer = 0.38 / fRate;
      }
      if (b.subTimer <= 0) {
        const aim = Math.atan2(this.player.y - b.y, this.player.x - b.x);
        for (let i = -2; i <= 2; i++) {
          this.fireEnemyBullet(b.x, b.y + 26, aim + i * 0.2, 235 * bSpeed, 'enemy_heavy');
        }
        b.subTimer = 2.2 / fRate;
      }
    } else {
      // Phase 3: Double counter-rotating spirals + twin lances
      if (b.attackTimer <= 0) {
        b.spiralAngle += 0.29;
        const arms = 8;
        for (let i = 0; i < arms; i++) {
          const ang = b.spiralAngle + (Math.PI * 2 * i) / arms;
          this.fireEnemyBullet(b.x, b.y + 8, ang, 210 * bSpeed, 'enemy_orb');
        }
        b.attackTimer = 0.33 / fRate;
      }
      if (b.subTimer <= 0) {
        const aimL = Math.atan2(this.player.y - (b.y + 24), this.player.x - (b.x - 67));
        const aimR = Math.atan2(this.player.y - (b.y + 24), this.player.x - (b.x + 67));
        this.fireEnemyBullet(b.x - 67, b.y + 24, aimL, 330 * bSpeed, 'enemy_lance');
        this.fireEnemyBullet(b.x + 67, b.y + 24, aimR, 330 * bSpeed, 'enemy_lance');
        b.subTimer = 1.35 / fRate;
      }
    }
  }

  private finalizeBossDeath(b: Boss): void {
    this.flashAlpha = 0.7;
    this.addShake(15, 0.6);
    sound.playExplosion(true);

    this.shockwaves.push({
      x: b.x,
      y: b.y,
      radius: 25,
      maxRadius: 460,
      alpha: 0.95,
      color: '#F59E0B',
    });

    for (let i = 0; i < 5; i++) {
      this.spawnExplosion(
        b.x + (Math.random() - 0.5) * 100,
        b.y + (Math.random() - 0.5) * 50,
        true
      );
    }

    const reward = 4500 * Math.max(1, Math.floor(b.wave / 3));
    this.addScore(reward, true);
    this.kills += 1;
    this.addFloatingText(b.x, b.y, `+${reward.toLocaleString()}`, '#FDE68A', 1.45);

    // Boss loot shower
    this.spawnPowerUp(b.x - 36, b.y, 'power');
    this.spawnPowerUp(b.x + 36, b.y, 'bomb');
    this.spawnPowerUp(b.x, b.y + 18, 'shield');
    for (let i = 0; i < 6; i++) {
      this.spawnPowerUp(
        b.x + (Math.random() - 0.5) * 110,
        b.y + (Math.random() - 0.5) * 50,
        'score'
      );
    }

    this.boss = null;
    this.emitHud();
  }

  private fireEnemyBullet(
    x: number,
    y: number,
    angle: number,
    speed: number,
    kind: 'enemy_orb' | 'enemy_lance' | 'enemy_heavy'
  ): void {
    this.bullets.push({
      id: this.nextId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: kind === 'enemy_heavy' ? 6.5 : kind === 'enemy_lance' ? 5 : 4.8,
      damage: 1,
      fromPlayer: false,
      kind,
      color: '#EF4444',
      age: 0,
    });
  }

  private updatePowerUps(dt: number): void {
    const p = this.player;
    for (const item of this.powerUps) {
      item.age += dt;
      item.vy = Math.min(130, item.vy + 140 * dt);
      item.vx *= 0.96;

      // Magnetic pull toward player when close (wider pull for score medals)
      const dist = Math.hypot(p.x - item.x, p.y - item.y);
      const pullRange = item.type === 'score' ? 165 : 110;
      if (p.hp > 0 && dist < pullRange) {
        const pull = item.type === 'score' ? 520 : 380;
        item.x += ((p.x - item.x) / Math.max(1, dist)) * pull * dt;
        item.y += ((p.y - item.y) / Math.max(1, dist)) * pull * dt;
      } else {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
      }

      item.x = Math.max(20, Math.min(ARENA_WIDTH - 20, item.x));
    }

    this.powerUps = this.powerUps.filter((item) => item.y < ARENA_HEIGHT + 30);
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.alpha -= pt.decay * dt;
      if (pt.kind === 'ring') {
        pt.size += 110 * dt;
      }
    }
    this.particles = this.particles.filter((pt) => pt.alpha > 0.02);

    for (const sw of this.shockwaves) {
      sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 6.5) + 180 * dt;
      sw.alpha = Math.max(0, 1 - sw.radius / sw.maxRadius);
    }
    this.shockwaves = this.shockwaves.filter((sw) => sw.radius < sw.maxRadius);

    for (const ft of this.floatingTexts) {
      ft.y += ft.vy * dt;
      ft.alpha -= dt * 1.15;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.alpha > 0.02);
  }

  // ---- Collision Detection ----

  private handleCollisions(): void {
    const p = this.player;

    // 1. Player bullets vs Enemies & Boss
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b.fromPlayer) continue;

      let hit = false;

      for (const e of this.enemies) {
        if (Math.hypot(b.x - e.x, b.y - e.y) <= e.radius + b.radius) {
          e.hp -= b.damage;
          e.hitFlash = 0.07;
          hit = true;
          sound.playHit();
          this.spawnParticles(b.x, b.y, '#FDE68A', 3, 120);
          break;
        }
      }

      if (!hit && this.boss && !this.boss.dying) {
        const dx = Math.abs(b.x - this.boss.x);
        const dy = Math.abs(b.y - this.boss.y);
        if (dx < 84 && dy < 38) {
          this.boss.hp -= b.damage;
          this.boss.hitFlash = 0.05;
          hit = true;
          sound.playHit();
          this.spawnParticles(b.x, b.y, '#FDE68A', 3, 110);
        }
      }

      if (hit) {
        this.bullets.splice(i, 1);
      }
    }

    if (p.hp <= 0) return;

    // 2. Player vs PowerUps
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const item = this.powerUps[i];
      if (Math.hypot(p.x - item.x, p.y - item.y) <= 26) {
        this.collectPowerUp(item);
        this.powerUps.splice(i, 1);
      }
    }

    // 3. Enemy bullets vs Player (+ Graze detection)
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.fromPlayer) continue;

      const dist = Math.hypot(b.x - p.x, b.y - p.y);
      if (dist <= p.radius + b.radius - 1) {
        this.bullets.splice(i, 1);
        this.damagePlayer();
      } else if (!b.grazed && dist <= p.radius + b.radius + 22) {
        b.grazed = true;
        this.grazes += 1;
        this.comboTimer = Math.min(COMBO_DURATION, this.comboTimer + 0.6);
        this.addScore(35, false);
        sound.playGraze();
        this.spawnParticles((p.x + b.x) / 2, (p.y + b.y) / 2, '#FDE68A', 3, 90);
      }
    }

    // 4. Direct Enemy / Boss body collision
    if (p.invulnTimer <= 0) {
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius + 6) {
          e.hp -= 50;
          this.damagePlayer();
          break;
        }
      }
      if (
        p.invulnTimer <= 0 &&
        this.boss &&
        !this.boss.dying &&
        Math.hypot(this.boss.x - p.x, this.boss.y - p.y) <= this.boss.radius + p.radius + 4
      ) {
        this.damagePlayer();
      }
    }
  }

  private handleEnemyKilled(e: Enemy): void {
    this.kills += 1;
    this.combo += 1;
    this.comboTimer = COMBO_DURATION;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const gained = this.addScore(e.scoreValue, true);
    const large = e.type === 'heavy' || e.type === 'carrier';
    this.spawnExplosion(e.x, e.y, large);
    sound.playExplosion(large);
    if (large) {
      this.addShake(5.5, 0.22);
    }

    this.addFloatingText(e.x, e.y - 6, `+${gained}`, '#F8FAFC', large ? 1.15 : 0.95);

    // Power-up drop table
    const roll = Math.random();
    if (e.type === 'heavy' || e.type === 'carrier') {
      if (this.player.weaponLevel < 5 && roll < 0.65) {
        this.spawnPowerUp(e.x, e.y, 'power');
      } else if (roll < 0.85) {
        this.spawnPowerUp(e.x, e.y, 'shield');
      } else {
        this.spawnPowerUp(e.x, e.y, 'bomb');
      }
      this.spawnPowerUp(e.x + 14, e.y - 6, 'score');
    } else if (roll < 0.14) {
      this.spawnPowerUp(e.x, e.y, this.player.weaponLevel < 5 ? 'power' : 'score');
    } else if (roll < 0.21) {
      this.spawnPowerUp(e.x, e.y, 'score');
    } else if (roll < 0.24) {
      this.spawnPowerUp(e.x, e.y, 'shield');
    } else if (roll < 0.26) {
      this.spawnPowerUp(e.x, e.y, 'bomb');
    }
  }

  private collectPowerUp(item: PowerUp): void {
    const p = this.player;
    sound.playPowerUp();

    if (item.type === 'power') {
      if (p.weaponLevel < 5) {
        p.weaponLevel += 1;
        this.addFloatingText(p.x, p.y - 26, `무기 Lv.${p.weaponLevel}`, '#FDE68A', 1.15);
      } else {
        p.overdriveTimer = 7.0;
        this.addScore(600, true);
        this.addFloatingText(p.x, p.y - 26, '과충전!', '#F59E0B', 1.2);
      }
    } else if (item.type === 'shield') {
      if (p.hp < p.maxHp) {
        p.hp += 1;
        this.addFloatingText(p.x, p.y - 26, '체력 회복 +1', '#34D399', 1.1);
      } else if (p.shield < 2) {
        p.shield += 1;
        this.addFloatingText(p.x, p.y - 26, '실드 강화', '#34D399', 1.1);
      } else {
        this.addScore(500, true);
        this.addFloatingText(p.x, p.y - 26, '+500', '#34D399', 1.05);
      }
    } else if (item.type === 'bomb') {
      if (p.bombs < p.maxBombs) {
        p.bombs += 1;
        this.addFloatingText(p.x, p.y - 26, '폭탄 +1', '#FCA5A5', 1.15);
      } else {
        this.addScore(750, true);
        this.addFloatingText(p.x, p.y - 26, '+750', '#FCA5A5', 1.1);
      }
    } else {
      const pts = this.addScore(200, true);
      this.comboTimer = Math.min(COMBO_DURATION, this.comboTimer + 0.8);
      this.addFloatingText(p.x, p.y - 22, `+${pts}`, '#7DD3FC', 0.95);
    }

    this.emitHud();
  }

  private damagePlayer(): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.hp <= 0) return;

    p.invulnTimer = 1.65;
    p.hitFlash = 0.2;
    this.addShake(9, 0.32);

    // Clear nearby bullets to prevent unfair double hits
    this.bullets = this.bullets.filter(
      (b) => b.fromPlayer || Math.hypot(b.x - p.x, b.y - p.y) > 130
    );

    if (p.shield > 0) {
      p.shield -= 1;
      sound.playPlayerHit();
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: 14,
        maxRadius: 140,
        alpha: 0.8,
        color: '#10B981',
      });
      this.addFloatingText(p.x, p.y - 28, '실드 방어!', '#34D399', 1.15);
      this.emitHud();
      return;
    }

    p.hp -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    if (p.weaponLevel > 1) {
      p.weaponLevel -= 1;
    }

    sound.playPlayerHit();
    this.flashAlpha = 0.35;
    this.spawnExplosion(p.x, p.y, false);
    this.addFloatingText(p.x, p.y - 28, '기체 피격!', '#FCA5A5', 1.15);
    this.emitHud();

    if (p.hp <= 0) {
      this.spawnExplosion(p.x, p.y, true);
      sound.playExplosion(true);
      this.addShake(14, 0.55);
      this.emitHud();

      // Short dramatic beat before Game Over overlay
      window.setTimeout(() => {
        if (this.destroyed) return;
        this.running = false;
        this.callbacks.onGameOver({
          score: Math.floor(this.score),
          wave: this.wave,
          kills: this.kills,
          maxCombo: this.maxCombo,
          grazes: this.grazes,
          shipId: this.ship.id,
          difficulty: this.diff.id,
        });
      }, 650);
    }
  }

  // ---- Utilities ----

  private getComboMultiplier(): number {
    return Math.min(8, 1 + Math.floor(this.combo / 4) * 0.5);
  }

  private addScore(base: number, applyCombo: boolean): number {
    const mult = this.diff.scoreMult * (applyCombo ? this.getComboMultiplier() : 1);
    const gained = Math.round(base * mult);
    this.score += gained;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    return gained;
  }

  private spawnPowerUp(x: number, y: number, type: PowerUpType): void {
    this.powerUps.push({
      id: this.nextId++,
      type,
      x: Math.max(24, Math.min(ARENA_WIDTH - 24, x)),
      y,
      vx: (Math.random() - 0.5) * 70,
      vy: -65,
      radius: 12,
      age: 0,
    });
  }

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    maxSpeed: number
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 2.6,
        alpha: 0.95,
        decay: 1.8 + Math.random() * 1.4,
        color,
        kind: 'spark',
      });
    }
  }

  private spawnExplosion(x: number, y: number, large: boolean): void {
    const count = large ? 28 : 14;
    const colors = ['#FEF3C7', '#F59E0B', '#F97316', '#EF4444', '#94A3B8'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (large ? 60 : 35) + Math.random() * (large ? 210 : 140);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: (large ? 3 : 2) + Math.random() * (large ? 4.5 : 3),
        alpha: 1,
        decay: 1.2 + Math.random() * 1.1,
        color: colors[Math.floor(Math.random() * colors.length)],
        kind: i % 4 === 0 ? 'debris' : 'spark',
      });
    }
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: large ? 12 : 6,
      alpha: 0.85,
      decay: large ? 2.1 : 3.2,
      color: '#F59E0B',
      kind: 'ring',
    });
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    this.floatingTexts.push({
      x: Math.max(48, Math.min(ARENA_WIDTH - 48, x)),
      y,
      vy: -42,
      text,
      color,
      alpha: 1,
      scale,
    });
  }

  private addShake(intensity: number, duration: number): void {
    if (this.reducedMotion) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private showBanner(
    title: string,
    subtitle: string,
    tone: BannerNotice['tone'],
    duration: number
  ): void {
    this.banner = {
      title,
      subtitle,
      tone,
      timer: duration,
      maxTimer: duration,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      highScore: Math.floor(this.highScore),
      wave: this.wave,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      shield: this.player.shield,
      weaponLevel: this.player.weaponLevel,
      bombs: this.player.bombs,
      maxBombs: this.player.maxBombs,
      combo: this.combo,
      comboTimerRatio: Math.max(0, this.comboTimer / COMBO_DURATION),
      maxCombo: this.maxCombo,
      kills: this.kills,
      grazes: this.grazes,
      overdriveRatio: Math.max(0, this.player.overdriveTimer / 7.0),
      boss:
        this.boss && !this.boss.dying
          ? {
              name: this.boss.name,
              hp: Math.max(0, Math.ceil(this.boss.hp)),
              maxHp: this.boss.maxHp,
              phase: this.boss.phase,
            }
          : null,
      autoFire: this.autoFire,
    });
  }
}
