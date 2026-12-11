import { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Home,
  Crosshair,
} from 'lucide-react';
import { GameEngine, GameOverStats } from '../game/engine';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  DIFFICULTIES,
  DifficultyId,
  GameState,
  HudSnapshot,
  SHIPS,
  ShipId,
} from '../game/types';
import { ShipSilhouette } from './ShipSilhouette';

const BACKDROP_SRC = '/src/assets/images/space_backdrop_nebula_1796801682747.jpg';

interface GameViewProps {
  gameState: GameState;
  shipId: ShipId;
  difficulty: DifficultyId;
  runKey: number;
  muted: boolean;
  gameOverStats: GameOverStats | null;
  isNewBest: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onGameOver: (stats: GameOverStats) => void;
}

export function GameView({
  gameState,
  shipId,
  difficulty,
  runKey,
  muted,
  gameOverStats,
  isNewBest,
  onToggleMute,
  onTogglePause,
  onRestart,
  onBackToTitle,
  onGameOver,
}: GameViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const ship = SHIPS[shipId];
  const diff = DIFFICULTIES[difficulty];

  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    highScore: 0,
    wave: 1,
    hp: diff.maxHp,
    maxHp: diff.maxHp,
    shield: 1,
    weaponLevel: 1,
    bombs: diff.startBombs,
    maxBombs: 5,
    combo: 0,
    comboTimerRatio: 0,
    maxCombo: 0,
    kills: 0,
    grazes: 0,
    overdriveRatio: 0,
    boss: null,
    autoFire: true,
  });

  // Mount & start GameEngine cleanly per runKey
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(
      canvas,
      shipId,
      difficulty,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onGameOver: (stats) => onGameOver(stats),
        onPauseToggle: () => onTogglePause(),
      },
      BACKDROP_SRC
    );

    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [shipId, difficulty, runKey, onGameOver, onTogglePause]);

  // Sync pause state to engine
  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.setPaused(gameState !== 'PLAYING');
  }, [gameState]);

  const hpStatusText =
    hud.hp <= 1 ? '위험' : hud.hp <= Math.ceil(hud.maxHp * 0.5) ? '주의' : '안정';
  const hpColorClass =
    hud.hp <= 1 ? 'text-red-400' : hud.hp <= Math.ceil(hud.maxHp * 0.5) ? 'text-amber-400' : 'text-emerald-400';

  const comboMult = Math.min(8, 1 + Math.floor(hud.combo / 4) * 0.5).toFixed(1);

  return (
    <div className="min-h-screen lg:h-screen bg-[#08111E] text-slate-100 flex flex-col overflow-hidden select-none">
      {/* Compact Top Bar (Mobile + Desktop) */}
      <header className="w-full border-b border-slate-800/80 bg-[#08111E]/95 shrink-0">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-13 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-base font-extrabold tracking-tight text-slate-50 whitespace-nowrap">
              스카이 스트라이커
            </span>
            <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
              {ship.name} · {diff.label}
            </span>
          </div>

          {/* Mobile Compact Live Score + Wave */}
          <div className="flex lg:hidden items-center gap-3 text-xs font-mono tabular-nums">
            <span className="text-amber-400 font-bold">W{hud.wave}</span>
            <span className="text-slate-100 font-bold">{hud.score.toLocaleString()}</span>
            <span className={hpColorClass}>HP {hud.hp}/{hud.maxHp}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-800 bg-[#0E1A2B] text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
              aria-label={muted ? '소리 켜기' : '소리 끄기'}
              title={muted ? '소리 켜기' : '소리 끄기'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              disabled={gameState === 'GAME_OVER'}
              className="inline-flex items-center gap-1.5 px-3 h-9 text-xs font-semibold rounded-lg border border-slate-800 bg-[#0E1A2B] text-slate-100 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              {gameState === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{gameState === 'PAUSED' ? '계속하기' : '일시정지'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Column Arcade Deck */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 lg:py-4 flex items-center justify-center min-h-0">
        <div className="w-full h-full grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] gap-5 items-center justify-items-center min-h-0">
          {/* Left Tactical Panel (Desktop) */}
          <aside className="hidden lg:flex flex-col gap-4 w-full max-w-[260px] self-stretch justify-center">
            {/* Aircraft & Hull Integrity */}
            <div className="rounded-xl border border-slate-800 bg-[#0E1A2B] p-4 space-y-4">
              <div className="flex items-center gap-3">
                <ShipSilhouette shipId={shipId} className="w-10 h-10 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-100 truncate">{ship.name}</div>
                  <div className="text-xs text-slate-400 truncate">{ship.weaponLabel}</div>
                </div>
              </div>

              {/* Hull Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">기체 체력</span>
                  <span className={`font-mono font-semibold tabular-nums ${hpColorClass}`}>
                    {hud.hp}/{hud.maxHp} · {hpStatusText}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: hud.maxHp }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-2.5 flex-1 rounded-xs transition-colors ${
                        idx < hud.hp
                          ? hud.hp <= 1
                            ? 'bg-red-500'
                            : 'bg-emerald-500'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Energy Shield */}
              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800/80">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span>에너지 실드</span>
                </span>
                <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                  {hud.shield > 0 ? `${hud.shield}겹 활성` : '없음'}
                </span>
              </div>
            </div>

            {/* Weapon System & Nova Bomb */}
            <div className="rounded-xl border border-slate-800 bg-[#0E1A2B] p-4 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">무기 단계</span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    Lv.{hud.weaponLevel} / 5
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((lv) => (
                    <div
                      key={lv}
                      className={`h-2 flex-1 rounded-xs ${
                        lv <= hud.weaponLevel ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                {hud.overdriveRatio > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-amber-300">
                      <span>과충전 활성</span>
                      <span className="font-mono tabular-nums">
                        {Math.ceil(hud.overdriveRatio * 100)}%
                      </span>
                    </div>
                    <div className="h-1 bg-slate-800 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${hud.overdriveRatio * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Bomb Trigger */}
              <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">특수 폭탄 (X / 우클릭)</span>
                  <span className="font-mono font-bold text-slate-100 tabular-nums">
                    {hud.bombs} / {hud.maxBombs}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerBomb()}
                  disabled={hud.bombs <= 0 || gameState !== 'PLAYING'}
                  className="w-full py-2.5 px-4 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-red-400"
                >
                  <Flame className="w-4 h-4" />
                  <span>노바 폭탄 발동</span>
                </button>
              </div>

              {/* Auto-fire toggle */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>자동 사격</span>
                </span>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleAutoFire()}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    hud.autoFire
                      ? 'bg-amber-400/15 border-amber-400/60 text-amber-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {hud.autoFire ? '켜짐' : '꺼짐'}
                </button>
              </div>
            </div>
          </aside>

          {/* Center Playfield Canvas */}
          <div className="relative flex flex-col items-center justify-center w-full h-full min-h-0">
            <div
              className="relative rounded-xl overflow-hidden border border-slate-700/80 bg-[#060D18] shadow-2xl shadow-black/50"
              style={{
                aspectRatio: `${ARENA_WIDTH} / ${ARENA_HEIGHT}`,
                width: `min(100%, calc((100dvh - 128px) * ${ARENA_WIDTH} / ${ARENA_HEIGHT}), ${ARENA_WIDTH}px)`,
                maxHeight: 'min(calc(100dvh - 128px), 760px)',
              }}
            >
              <canvas
                ref={canvasRef}
                className="w-full h-full block touch-none cursor-crosshair"
              />

              {/* Pause Modal */}
              {gameState === 'PAUSED' && (
                <div className="absolute inset-0 bg-[#08111E]/85 backdrop-blur-xs flex items-center justify-center p-6">
                  <div className="w-full max-w-xs rounded-xl border border-slate-700 bg-[#0E1A2B] p-6 text-center space-y-5">
                    <div className="space-y-1">
                      <h2 className="font-display text-2xl font-bold text-slate-50">
                        일시정지
                      </h2>
                      <p className="text-xs text-slate-400">
                        웨이브 {hud.wave} · 현재 {hud.score.toLocaleString()}점
                      </p>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <button
                        type="button"
                        onClick={onTogglePause}
                        className="w-full py-2.5 px-4 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-slate-950" />
                        <span>계속하기</span>
                      </button>
                      <button
                        type="button"
                        onClick={onRestart}
                        className="w-full py-2.5 px-4 text-sm font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>다시 하기</span>
                      </button>
                      <button
                        type="button"
                        onClick={onBackToTitle}
                        className="w-full py-2.5 px-4 text-sm font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800/60 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Home className="w-4 h-4" />
                        <span>타이틀로</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Game Over Modal */}
              {gameState === 'GAME_OVER' && gameOverStats && (
                <div className="absolute inset-0 bg-[#08111E]/88 backdrop-blur-xs flex items-center justify-center p-5">
                  <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#0E1A2B] p-6 space-y-5">
                    <div className="text-center space-y-1.5">
                      {isNewBest && (
                        <p className="text-xs font-bold text-amber-400">
                          새로운 최고 기록 달성
                        </p>
                      )}
                      <h2 className="font-display text-2xl font-extrabold text-slate-50">
                        작전 종료
                      </h2>
                      <p className="font-mono text-3xl font-bold text-amber-400 tabular-nums pt-1">
                        {gameOverStats.score.toLocaleString()}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800 text-xs">
                      <div>
                        <dt className="text-slate-400">도달 웨이브</dt>
                        <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                          웨이브 {gameOverStats.wave}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">격추 수</dt>
                        <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                          {gameOverStats.kills}기
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">최대 콤보</dt>
                        <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                          {gameOverStats.maxCombo} 콤보
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">탄막 스침 (그레이즈)</dt>
                        <dd className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                          {gameOverStats.grazes}회
                        </dd>
                      </div>
                    </dl>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={onRestart}
                        className="flex-1 py-3 px-4 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>다시 하기</span>
                      </button>
                      <button
                        type="button"
                        onClick={onBackToTitle}
                        className="py-3 px-4 text-sm font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        타이틀로
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Touch Action Strip (hidden on lg desktop) */}
            <div className="flex lg:hidden items-center justify-between w-full max-w-[440px] mt-2.5 gap-3">
              <div className="text-xs text-slate-300 font-mono tabular-nums">
                Lv.{hud.weaponLevel} · 실드 {hud.shield} · 콤보 {hud.combo}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.triggerBomb()}
                disabled={hud.bombs <= 0 || gameState !== 'PLAYING'}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-500 disabled:bg-slate-800 disabled:text-slate-500 text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>폭탄 ({hud.bombs})</span>
              </button>
            </div>
          </div>

          {/* Right Tactical Panel (Desktop) */}
          <aside className="hidden lg:flex flex-col gap-4 w-full max-w-[260px] self-stretch justify-center">
            {/* Score & Wave Readout */}
            <div className="rounded-xl border border-slate-800 bg-[#0E1A2B] p-4 space-y-4">
              <div>
                <div className="text-xs text-slate-400">현재 점수</div>
                <div className="font-mono text-3xl font-bold text-slate-50 tabular-nums mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/80 text-xs">
                <div>
                  <div className="text-slate-400">최고 점수</div>
                  <div className="font-mono text-sm font-bold text-amber-400 tabular-nums mt-0.5">
                    {hud.highScore.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">현재 웨이브</div>
                  <div className="font-mono text-sm font-bold text-slate-100 tabular-nums mt-0.5">
                    웨이브 {hud.wave}
                  </div>
                </div>
              </div>

              {/* Combo Gauge */}
              <div className="pt-3 border-t border-slate-800/80 space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-slate-400">연속 콤보</span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {hud.combo} ({comboMult}x)
                  </span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${hud.comboTimerRatio * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>격추 {hud.kills}기</span>
                  <span>그레이즈 {hud.grazes}회</span>
                </div>
              </div>
            </div>

            {/* Clean Controls Reference */}
            <div className="rounded-xl border border-slate-800 bg-[#0E1A2B] p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">조작 안내</h3>
              <dl className="space-y-1.5 text-xs">
                <ControlRow keys="WASD / 방향키" action="기체 이동" />
                <ControlRow keys="마우스 드래그" action="직접 조종" />
                <ControlRow keys="Shift" action="정밀 저속 회피" />
                <ControlRow keys="X / 우클릭" action="노바 폭탄" />
                <ControlRow keys="P / ESC" action="일시정지" />
              </dl>

              <div className="pt-3 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400">
                <div>P 무기 강화 · S 체력/실드 회복</div>
                <div>B 폭탄 충전 · ★ 점수 코어</div>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function ControlRow({ keys, action }: { keys: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="font-mono text-[11px] text-slate-300">{keys}</dt>
      <dd className="text-slate-400">{action}</dd>
    </div>
  );
}
