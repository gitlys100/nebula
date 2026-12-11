import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BannerNotice,
  Boss,
  Bullet,
  Enemy,
  FloatingText,
  Particle,
  Player,
  PowerUp,
  ShipConfig,
  Shockwave,
  Star,
} from './types';

export interface RenderState {
  time: number;
  scrollY: number;
  shakeX: number;
  shakeY: number;
  flashAlpha: number;
  stars: Star[];
  player: Player;
  ship: ShipConfig;
  bullets: Bullet[];
  enemies: Enemy[];
  boss: Boss | null;
  powerUps: PowerUp[];
  particles: Particle[];
  shockwaves: Shockwave[];
  floatingTexts: FloatingText[];
  banner: BannerNotice | null;
  backdropImage: HTMLImageElement | null;
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: RenderState
): void {
  ctx.save();
  ctx.translate(state.shakeX, state.shakeY);

  // 1. Deep midnight navy arena base
  const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
  bgGrad.addColorStop(0, '#060D18');
  bgGrad.addColorStop(0.55, '#091526');
  bgGrad.addColorStop(1, '#0D1E34');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(-16, -16, ARENA_WIDTH + 32, ARENA_HEIGHT + 32);

  // 2. Subtle orbital backdrop artwork (low opacity so bullets remain razor-clear)
  if (state.backdropImage && state.backdropImage.complete && state.backdropImage.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    const img = state.backdropImage;
    const scale = Math.max(ARENA_WIDTH / img.naturalWidth, ARENA_HEIGHT / img.naturalHeight) * 1.15;
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const driftY = ((state.scrollY * 0.14) % drawH) - drawH;
    const drawX = (ARENA_WIDTH - drawW) / 2;
    ctx.drawImage(img, drawX, driftY, drawW, drawH);
    ctx.drawImage(img, drawX, driftY + drawH, drawW, drawH);
    ctx.restore();
  }

  // 3. Subtle tactical altitude grid lines
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
  ctx.lineWidth = 1;
  const gridSpacing = 80;
  const gridOffset = state.scrollY % gridSpacing;
  for (let x = gridSpacing; x < ARENA_WIDTH; x += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA_HEIGHT);
    ctx.stroke();
  }
  for (let y = gridOffset; y < ARENA_HEIGHT; y += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA_WIDTH, y);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Multi-layer parallax starfield
  for (const star of state.stars) {
    ctx.fillStyle = star.tint;
    ctx.globalAlpha = star.alpha;
    ctx.fillRect(star.x, star.y, star.size, star.size * (star.speed > 110 ? 2.4 : 1.2));
  }
  ctx.globalAlpha = 1;

  // 5. Shockwaves (under entities)
  for (const sw of state.shockwaves) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = sw.alpha;
    ctx.lineWidth = 4 + (1 - sw.radius / sw.maxRadius) * 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = '#FEF3C7';
    ctx.globalAlpha = sw.alpha * 0.5;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // 6. Power-ups
  for (const p of state.powerUps) {
    drawPowerUp(ctx, p, state.time);
  }

  // 7. Sniper telegraph lines (drawn beneath enemies/bullets)
  for (const enemy of state.enemies) {
    if (enemy.type === 'sniper' && enemy.telegraphTimer && enemy.telegraphTimer > 0 && enemy.aimAngle !== undefined) {
      ctx.save();
      const pulse = 0.35 + Math.sin(state.time * 32) * 0.25;
      ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(
        enemy.x + Math.cos(enemy.aimAngle) * 760,
        enemy.y + Math.sin(enemy.aimAngle) * 760
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // 8. Enemies
  for (const enemy of state.enemies) {
    drawEnemy(ctx, enemy, state.time);
  }

  // 9. Boss
  if (state.boss) {
    drawBoss(ctx, state.boss, state.time);
  }

  // 10. Player Bullets
  for (const b of state.bullets) {
    if (b.fromPlayer) {
      drawPlayerBullet(ctx, b);
    }
  }

  // 11. Player Aircraft
  if (state.player.hp > 0) {
    drawPlayer(ctx, state.player, state.ship, state.time);
  }

  // 12. Enemy Bullets (drawn ABOVE player & enemies so patterns are always legible)
  for (const b of state.bullets) {
    if (!b.fromPlayer) {
      drawEnemyBullet(ctx, b, state.time);
    }
  }

  // 13. Particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    if (pt.kind === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'debris') {
      ctx.fillStyle = pt.color;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.alpha * 8);
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 14. Floating score / status popups
  for (const ft of state.floatingTexts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.alpha);
    ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", "Noto Sans KR", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#08111E';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // 15. Screen impact flash
  if (state.flashAlpha > 0.01) {
    ctx.fillStyle = `rgba(254, 243, 199, ${state.flashAlpha})`;
    ctx.fillRect(-16, -16, ARENA_WIDTH + 32, ARENA_HEIGHT + 32);
  }

  // 16. In-canvas Boss HP bar (top margin, never obscures center playfield)
  if (state.boss && !state.boss.dying) {
    drawBossBar(ctx, state.boss);
  }

  // 17. Wave / Boss Warning Banner
  if (state.banner && state.banner.timer > 0) {
    drawBanner(ctx, state.banner);
  }

  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: Player,
  ship: ShipConfig,
  time: number
): void {
  // Invulnerability blink
  if (p.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
    return;
  }

  ctx.save();
  ctx.translate(p.x, p.y);

  // Subtle horizontal bank squash for flight feel
  const bankScale = 1 - Math.abs(p.bankAngle) * 0.16;
  ctx.scale(bankScale, 1);

  // Overdrive aura
  if (p.overdriveTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#F59E0B';
    ctx.globalAlpha = 0.4 + Math.sin(time * 24) * 0.2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active energy shield
  if (p.shield > 0) {
    ctx.save();
    ctx.strokeStyle = p.shield >= 2 ? '#34D399' : '#10B981';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.lineWidth = p.shield >= 2 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(0, -1, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Animated twin afterburner plumes
  const flicker = 0.78 + Math.sin(time * 55) * 0.22;
  const flameLen = (p.vy < -20 ? 22 : 16) * flicker;
  for (const offsetX of [-7, 7]) {
    const grad = ctx.createLinearGradient(offsetX, 14, offsetX, 14 + flameLen);
    grad.addColorStop(0, '#FEF3C7');
    grad.addColorStop(0.45, ship.accentColor);
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(offsetX - 3.2, 13);
    ctx.lineTo(offsetX + 3.2, 13);
    ctx.lineTo(offsetX, 14 + flameLen);
    ctx.closePath();
    ctx.fill();
  }

  const hitColor = p.hitFlash > 0 ? '#FFFFFF' : ship.hullColor;

  if (ship.id === 'falcon') {
    // Swept tactical delta interceptor
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 10);
    ctx.lineTo(14, 15);
    ctx.lineTo(6, 11);
    ctx.lineTo(0, 16);
    ctx.lineTo(-6, 11);
    ctx.lineTo(-14, 15);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();

    // Main fuselage
    ctx.fillStyle = hitColor;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(9, -2);
    ctx.lineTo(19, 9);
    ctx.lineTo(12, 12);
    ctx.lineTo(5, 7);
    ctx.lineTo(0, 14);
    ctx.lineTo(-5, 7);
    ctx.lineTo(-12, 12);
    ctx.lineTo(-19, 9);
    ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fill();

    // Amber wing stripes
    ctx.fillStyle = ship.trimColor;
    ctx.fillRect(-15, 4, 5, 3);
    ctx.fillRect(10, 4, 5, 3);
  } else if (ship.id === 'storm') {
    // Heavy twin-boom assault gunship
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-22, 12);
    ctx.lineTo(-18, -10);
    ctx.lineTo(-8, -14);
    ctx.lineTo(0, -22);
    ctx.lineTo(8, -14);
    ctx.lineTo(18, -10);
    ctx.lineTo(22, 12);
    ctx.lineTo(12, 16);
    ctx.lineTo(-12, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hitColor;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(7, -8);
    ctx.lineTo(16, -6);
    ctx.lineTo(19, 10);
    ctx.lineTo(9, 13);
    ctx.lineTo(5, 8);
    ctx.lineTo(-5, 8);
    ctx.lineTo(-9, 13);
    ctx.lineTo(-19, 10);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-7, -8);
    ctx.closePath();
    ctx.fill();

    // Heavy twin barrels & orange stripes
    ctx.fillStyle = ship.trimColor;
    ctx.fillRect(-13, -15, 3.5, 11);
    ctx.fillRect(9.5, -15, 3.5, 11);
  } else {
    // Mirage-X: sleek forward-swept needle fighter
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(7, -4);
    ctx.lineTo(21, -2);
    ctx.lineTo(16, 13);
    ctx.lineTo(6, 9);
    ctx.lineTo(0, 15);
    ctx.lineTo(-6, 9);
    ctx.lineTo(-16, 13);
    ctx.lineTo(-21, -2);
    ctx.lineTo(-7, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hitColor;
    ctx.beginPath();
    ctx.moveTo(0, -29);
    ctx.lineTo(6, -6);
    ctx.lineTo(19, 0);
    ctx.lineTo(14, 10);
    ctx.lineTo(4, 6);
    ctx.lineTo(0, 13);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-14, 10);
    ctx.lineTo(-19, 0);
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = ship.trimColor;
    ctx.fillRect(-14, 1, 5, 2.5);
    ctx.fillRect(9, 1, 5, 2.5);
  }

  // Cockpit canopy
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.ellipse(0, -6, 3.2, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.ellipse(0, -7, 1.9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Focus Mode hitbox indicator (precise arcade dodge core)
  if (p.focusing) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 1, 0, Math.PI * 2);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  ctx.save();
  ctx.translate(e.x, e.y);

  const flash = e.hitFlash > 0;
  const baseBody = flash ? '#FFFFFF' : '#334155';
  const darkMetal = flash ? '#F8FAFC' : '#1E293B';

  if (e.type === 'scout') {
    // Sleek inverted dart drone
    ctx.fillStyle = darkMetal;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(15, -8);
    ctx.lineTo(6, -13);
    ctx.lineTo(0, -7);
    ctx.lineTo(-6, -13);
    ctx.lineTo(-15, -8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = flash ? '#FFFFFF' : '#64748B';
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(9, -6);
    ctx.lineTo(-9, -6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 1, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'interceptor') {
    // Angular twin-wing striker
    ctx.fillStyle = baseBody;
    ctx.beginPath();
    ctx.moveTo(0, 19);
    ctx.lineTo(18, -2);
    ctx.lineTo(14, -15);
    ctx.lineTo(5, -9);
    ctx.lineTo(-5, -9);
    ctx.lineTo(-14, -15);
    ctx.lineTo(-18, -2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
    ctx.fillRect(-3.5, -9, 7, 18);

    ctx.fillStyle = '#F97316';
    ctx.fillRect(-13, -6, 4, 3);
    ctx.fillRect(9, -6, 4, 3);
  } else if (e.type === 'heavy') {
    // Armored octagonal gunship
    ctx.fillStyle = darkMetal;
    ctx.beginPath();
    ctx.moveTo(-24, -12);
    ctx.lineTo(24, -12);
    ctx.lineTo(28, 6);
    ctx.lineTo(14, 22);
    ctx.lineTo(-14, 22);
    ctx.lineTo(-28, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = baseBody;
    ctx.fillRect(-18, -14, 36, 26);

    ctx.fillStyle = flash ? '#FFFFFF' : '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 3, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FCA5A5';
    ctx.beginPath();
    ctx.arc(0, 3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Small HP bar for heavy enemies
    drawMiniHpBar(ctx, e.hp / e.maxHp, 36, -24);
  } else if (e.type === 'sniper') {
    // Long-rail precision frigate
    ctx.fillStyle = darkMetal;
    ctx.beginPath();
    ctx.moveTo(0, 24);
    ctx.lineTo(12, 0);
    ctx.lineTo(20, -16);
    ctx.lineTo(6, -12);
    ctx.lineTo(-6, -12);
    ctx.lineTo(-20, -16);
    ctx.lineTo(-12, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = flash ? '#FFFFFF' : '#94A3B8';
    ctx.fillRect(-2.5, -10, 5, 32);

    const glow = 0.65 + Math.sin(time * 20) * 0.35;
    ctx.fillStyle = `rgba(239, 68, 68, ${glow})`;
    ctx.beginPath();
    ctx.arc(0, 14, 4, 0, Math.PI * 2);
    ctx.fill();

    drawMiniHpBar(ctx, e.hp / e.maxHp, 28, -22);
  } else {
    // Carrier dreadnought
    ctx.fillStyle = darkMetal;
    ctx.fillRect(-32, -18, 64, 36);
    ctx.fillStyle = baseBody;
    ctx.fillRect(-26, -22, 16, 44);
    ctx.fillRect(10, -22, 16, 44);
    ctx.fillStyle = flash ? '#FFFFFF' : '#64748B';
    ctx.fillRect(-10, -14, 20, 28);

    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-20, -8, 4, 16);
    ctx.fillRect(16, -8, 4, 16);

    drawMiniHpBar(ctx, e.hp / e.maxHp, 48, -29);
  }

  ctx.restore();
}

function drawMiniHpBar(
  ctx: CanvasRenderingContext2D,
  ratio: number,
  width: number,
  yOffset: number
): void {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (clamped >= 0.999) return;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(-width / 2, yOffset, width, 4);
  ctx.fillStyle = clamped > 0.45 ? '#F59E0B' : '#EF4444';
  ctx.fillRect(-width / 2, yOffset, width * clamped, 4);
}

function drawBoss(ctx: CanvasRenderingContext2D, b: Boss, time: number): void {
  ctx.save();
  ctx.translate(b.x, b.y);

  const flash = b.hitFlash > 0;
  const phaseColor = b.phase === 1 ? '#F59E0B' : b.phase === 2 ? '#F97316' : '#EF4444';

  // Engine glow at top
  const pulse = 0.75 + Math.sin(time * 25) * 0.25;
  ctx.fillStyle = phaseColor;
  ctx.globalAlpha = 0.45 * pulse;
  ctx.beginPath();
  ctx.ellipse(-42, -36, 12, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(42, -36, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Outer armored wing structure
  ctx.fillStyle = flash ? '#FFFFFF' : '#1E293B';
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(34, 34);
  ctx.lineTo(94, 14);
  ctx.lineTo(104, -18);
  ctx.lineTo(66, -34);
  ctx.lineTo(28, -26);
  ctx.lineTo(-28, -26);
  ctx.lineTo(-66, -34);
  ctx.lineTo(-104, -18);
  ctx.lineTo(-94, 14);
  ctx.lineTo(-34, 34);
  ctx.closePath();
  ctx.fill();

  // Mid armor plates
  ctx.fillStyle = flash ? '#F8FAFC' : '#334155';
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.lineTo(26, 26);
  ctx.lineTo(74, 8);
  ctx.lineTo(80, -14);
  ctx.lineTo(44, -22);
  ctx.lineTo(-44, -22);
  ctx.lineTo(-80, -14);
  ctx.lineTo(-74, 8);
  ctx.lineTo(-26, 26);
  ctx.closePath();
  ctx.fill();

  // Highlight armor trim
  ctx.strokeStyle = flash ? '#FFFFFF' : '#64748B';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Wing weapon pods
  ctx.fillStyle = flash ? '#FFFFFF' : '#475569';
  ctx.fillRect(-74, 4, 14, 24);
  ctx.fillRect(60, 4, 14, 24);
  ctx.fillStyle = phaseColor;
  ctx.fillRect(-70, 22, 6, 8);
  ctx.fillRect(64, 22, 6, 8);

  // Central reactor core
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 4, 19, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = flash ? '#FFFFFF' : phaseColor;
  ctx.beginPath();
  ctx.arc(0, 4, 12 + Math.sin(time * 12) * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(0, 4, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayerBullet(ctx: CanvasRenderingContext2D, b: Bullet): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  const angle = Math.atan2(b.vy, b.vx) + Math.PI / 2;
  ctx.rotate(angle);

  if (b.kind === 'plasma') {
    ctx.fillStyle = b.color;
    ctx.fillRect(-3.2, -13, 6.4, 24);
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(-1.5, -11, 3, 20);
  } else if (b.kind === 'missile') {
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(3.5, 5);
    ctx.lineTo(-3.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = b.color;
    ctx.fillRect(-2.2, -9, 4.4, 18);
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(-1, -7, 2, 14);
  }
  ctx.restore();
}

function drawEnemyBullet(
  ctx: CanvasRenderingContext2D,
  b: Bullet,
  time: number
): void {
  ctx.save();
  ctx.translate(b.x, b.y);

  if (b.kind === 'enemy_lance') {
    const angle = Math.atan2(b.vy, b.vx) + Math.PI / 2;
    ctx.rotate(angle);
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, 2, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === 'enemy_heavy') {
    const r = b.radius + Math.sin(time * 20 + b.id) * 0.8;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2.2, b.radius * 0.52), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  p: PowerUp,
  time: number
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const pulse = 1 + Math.sin(time * 9 + p.id) * 0.08;
  ctx.scale(pulse, pulse);

  const palette: Record<PowerUp['type'], { bg: string; border: string; label: string }> = {
    power: { bg: '#D97706', border: '#FDE68A', label: 'P' },
    shield: { bg: '#059669', border: '#A7F3D0', label: 'S' },
    bomb: { bg: '#DC2626', border: '#FECACA', label: 'B' },
    score: { bg: '#0284C7', border: '#BAE6FD', label: '★' },
  };
  const cfg = palette[p.type];

  ctx.fillStyle = cfg.bg;
  ctx.strokeStyle = cfg.border;
  ctx.lineWidth = 2;

  if (p.type === 'score') {
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 22, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.label, 0, 1);
  }

  ctx.restore();
}

function drawBossBar(ctx: CanvasRenderingContext2D, b: Boss): void {
  const padX = 28;
  const barW = ARENA_WIDTH - padX * 2;
  const y = 16;
  const ratio = Math.max(0, Math.min(1, b.hp / b.maxHp));

  ctx.save();
  ctx.fillStyle = 'rgba(8, 17, 30, 0.82)';
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(padX - 8, y - 6, barW + 16, 36, 6);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 12px "Noto Sans KR", sans-serif';
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.fillText(`${b.name}  ·  페이즈 ${b.phase}/3`, padX, y + 7);

  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#CBD5E1';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(ratio * 100)}%`, padX + barW, y + 7);

  // Track
  ctx.fillStyle = 'rgba(51, 65, 85, 0.85)';
  ctx.fillRect(padX, y + 14, barW, 8);

  // Fill
  ctx.fillStyle = b.phase === 1 ? '#F59E0B' : b.phase === 2 ? '#F97316' : '#EF4444';
  ctx.fillRect(padX, y + 14, barW * ratio, 8);

  // Phase notches
  ctx.fillStyle = '#08111E';
  ctx.fillRect(padX + barW * 0.33, y + 14, 2, 8);
  ctx.fillRect(padX + barW * 0.66, y + 14, 2, 8);

  ctx.restore();
}

function drawBanner(ctx: CanvasRenderingContext2D, banner: BannerNotice): void {
  const progress = 1 - banner.timer / banner.maxTimer;
  let alpha = 1;
  if (progress < 0.12) alpha = progress / 0.12;
  else if (progress > 0.82) alpha = (1 - progress) / 0.18;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const cy = ARENA_HEIGHT * 0.36;

  ctx.fillStyle =
    banner.tone === 'warning'
      ? 'rgba(127, 29, 29, 0.86)'
      : banner.tone === 'clear'
        ? 'rgba(6, 78, 59, 0.84)'
        : 'rgba(15, 23, 42, 0.86)';
  ctx.fillRect(0, cy - 34, ARENA_WIDTH, 68);

  ctx.fillStyle =
    banner.tone === 'warning'
      ? '#EF4444'
      : banner.tone === 'clear'
        ? '#10B981'
        : '#F59E0B';
  ctx.fillRect(0, cy - 34, ARENA_WIDTH, 2);
  ctx.fillRect(0, cy + 32, ARENA_WIDTH, 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 22px "Outfit", "Noto Sans KR", sans-serif';
  ctx.fillText(banner.title, ARENA_WIDTH / 2, cy - 4);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 13px "Noto Sans KR", sans-serif';
  ctx.fillText(banner.subtitle, ARENA_WIDTH / 2, cy + 18);

  ctx.restore();
}
