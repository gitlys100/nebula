export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type DifficultyId = 'normal' | 'hard' | 'ace';

export type ShipId = 'falcon' | 'storm' | 'mirage';

export type EnemyType = 'scout' | 'interceptor' | 'heavy' | 'sniper' | 'carrier';

export type PowerUpType = 'power' | 'shield' | 'bomb' | 'score';

export interface ShipConfig {
  id: ShipId;
  name: string;
  role: string;
  description: string;
  weaponLabel: string;
  accentColor: string;
  hullColor: string;
  trimColor: string;
  speed: number;
  focusSpeed: number;
  fireInterval: number;
  damageMultiplier: number;
  stats: {
    firepower: number; // 1-5
    speed: number; // 1-5
    spread: number; // 1-5
  };
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  summary: string;
  maxHp: number;
  startBombs: number;
  enemyHpMult: number;
  enemyFireRateMult: number;
  bulletSpeedMult: number;
  scoreMult: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number; // 0 to 2
  weaponLevel: number; // 1 to 5
  bombs: number;
  maxBombs: number;
  invulnTimer: number;
  fireCooldown: number;
  missileCooldown: number;
  overdriveTimer: number;
  focusing: boolean;
  bankAngle: number;
  hitFlash: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  fromPlayer: boolean;
  kind: 'vulcan' | 'plasma' | 'missile' | 'enemy_orb' | 'enemy_lance' | 'enemy_heavy';
  color: string;
  homing?: boolean;
  grazed?: boolean;
  age: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  scoreValue: number;
  age: number;
  fireTimer: number;
  phaseOffset: number;
  hitFlash: number;
  targetX?: number;
  targetY?: number;
  aimAngle?: number;
  telegraphTimer?: number;
}

export interface Boss {
  name: string;
  wave: number;
  x: number;
  y: number;
  targetY: number;
  vx: number;
  radius: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  age: number;
  attackTimer: number;
  subTimer: number;
  spiralAngle: number;
  hitFlash: number;
  entering: boolean;
  dying: boolean;
  deathTimer: number;
}

export interface PowerUp {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  kind: 'spark' | 'smoke' | 'ring' | 'debris';
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  alpha: number;
  scale: number;
}

export interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
  tint: string;
}

export interface BannerNotice {
  title: string;
  subtitle: string;
  tone: 'neutral' | 'warning' | 'clear';
  timer: number;
  maxTimer: number;
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  wave: number;
  hp: number;
  maxHp: number;
  shield: number;
  weaponLevel: number;
  bombs: number;
  maxBombs: number;
  combo: number;
  comboTimerRatio: number; // 0-1
  maxCombo: number;
  kills: number;
  grazes: number;
  overdriveRatio: number; // 0-1
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
  } | null;
  autoFire: boolean;
}

export interface ScoreRecord {
  id: string;
  score: number;
  wave: number;
  shipId: ShipId;
  difficulty: DifficultyId;
  kills: number;
  maxCombo: number;
  date: string;
}

export const ARENA_WIDTH = 560;
export const ARENA_HEIGHT = 760;

export const SHIPS: Record<ShipId, ShipConfig> = {
  falcon: {
    id: 'falcon',
    name: '팔콘 Mk-II',
    role: '균형형 요격기',
    description: '넓은 부채꼴 탄막과 안정적인 기동력으로 모든 상황에 대응합니다.',
    weaponLabel: '광역 벌컨 · 스프레드',
    accentColor: '#F59E0B',
    hullColor: '#CBD5E1',
    trimColor: '#F59E0B',
    speed: 350,
    focusSpeed: 165,
    fireInterval: 0.115,
    damageMultiplier: 1.0,
    stats: {
      firepower: 4,
      speed: 4,
      spread: 4,
    },
  },
  storm: {
    id: 'storm',
    name: '스톰 브레이커',
    role: '중화력 강습기',
    description: '전방 집중 트윈 플라즈마와 고위력 미사일로 대형 기체를 빠르게 격파합니다.',
    weaponLabel: '트윈 플라즈마 · 미사일',
    accentColor: '#F97316',
    hullColor: '#94A3B8',
    trimColor: '#EA580C',
    speed: 300,
    focusSpeed: 145,
    fireInterval: 0.13,
    damageMultiplier: 1.28,
    stats: {
      firepower: 5,
      speed: 3,
      spread: 3,
    },
  },
  mirage: {
    id: 'mirage',
    name: '미라주-X',
    role: '고속 기동기',
    description: '압도적인 회피 속도와 유도 마이크로 미사일로 탄막 사이를 누빕니다.',
    weaponLabel: '고속 연사 · 유도탄',
    accentColor: '#38BDF8',
    hullColor: '#E2E8F0',
    trimColor: '#0284C7',
    speed: 415,
    focusSpeed: 190,
    fireInterval: 0.092,
    damageMultiplier: 0.88,
    stats: {
      firepower: 3,
      speed: 5,
      spread: 5,
    },
  },
};

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    label: '보통',
    summary: '체력 5 · 폭탄 3 · 점수 x1.0',
    maxHp: 5,
    startBombs: 3,
    enemyHpMult: 1.0,
    enemyFireRateMult: 1.0,
    bulletSpeedMult: 1.0,
    scoreMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: '어려움',
    summary: '체력 4 · 폭탄 2 · 점수 x1.35',
    maxHp: 4,
    startBombs: 2,
    enemyHpMult: 1.22,
    enemyFireRateMult: 1.22,
    bulletSpeedMult: 1.15,
    scoreMult: 1.35,
  },
  ace: {
    id: 'ace',
    label: '에이스',
    summary: '체력 3 · 폭탄 2 · 점수 x1.8',
    maxHp: 3,
    startBombs: 2,
    enemyHpMult: 1.45,
    enemyFireRateMult: 1.45,
    bulletSpeedMult: 1.28,
    scoreMult: 1.8,
  },
};

export const SHIP_LIST: ShipConfig[] = [SHIPS.falcon, SHIPS.storm, SHIPS.mirage];
export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTIES.normal,
  DIFFICULTIES.hard,
  DIFFICULTIES.ace,
];
