import { useState } from 'react';
import { Volume2, VolumeX, Play, Trophy } from 'lucide-react';
import {
  DIFFICULTIES,
  DIFFICULTY_LIST,
  DifficultyId,
  SHIP_LIST,
  SHIPS,
  ScoreRecord,
  ShipId,
} from '../game/types';
import { ShipSilhouette } from './ShipSilhouette';

const KEY_ART_SRC = '/src/assets/images/title_key_art_fighter_1796801683836.jpg';

interface TitleScreenProps {
  selectedShip: ShipId;
  selectedDifficulty: DifficultyId;
  records: ScoreRecord[];
  muted: boolean;
  onSelectShip: (id: ShipId) => void;
  onSelectDifficulty: (id: DifficultyId) => void;
  onToggleMute: () => void;
  onStartGame: () => void;
}

export function TitleScreen({
  selectedShip,
  selectedDifficulty,
  records,
  muted,
  onSelectShip,
  onSelectDifficulty,
  onToggleMute,
  onStartGame,
}: TitleScreenProps) {
  const [imageError, setImageError] = useState(false);
  const activeShip = SHIPS[selectedShip];
  const activeDiff = DIFFICULTIES[selectedDifficulty];

  return (
    <div className="min-h-screen bg-[#08111E] text-slate-100 flex flex-col">
      {/* Compact Single-Row Top Bar */}
      <header className="w-full border-b border-slate-800/80 bg-[#08111E]/95">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
            스카이 스트라이커
          </span>

          <div className="hidden md:flex items-center gap-4 text-xs text-slate-400 whitespace-nowrap">
            <span>종스크롤 아케이드 슈팅</span>
            <span aria-hidden="true">·</span>
            <span>키보드 / 마우스 / 터치 지원</span>
            {records.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-200 font-mono tabular-nums">
                  최고 {records[0].score.toLocaleString()}점
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700/80 rounded-lg hover:bg-slate-800 hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            aria-label={muted ? '소리 켜기' : '소리 끄기'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span>{muted ? '음소거' : '효과음 켜짐'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-10 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Mission Brief, Aircraft & Difficulty Setup, Primary CTA */}
          <section className="lg:col-span-7 flex flex-col justify-between gap-7">
            <div className="space-y-3">
              <p className="text-sm font-medium text-amber-400">
                궤도 방어 작전
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-50 leading-tight text-balance">
                탄막을 뚫고 궤도 상공을 지켜내세요
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                적 편대를 격파해 무기를 5단계까지 강화하고, 3웨이브마다 등장하는 대형 보스의 패턴을 공략하세요.
              </p>
            </div>

            {/* Aircraft Selection */}
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-200">기체 선택</h2>
                <span className="text-xs text-slate-400">
                  {activeShip.name} · {activeShip.weaponLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SHIP_LIST.map((ship) => {
                  const selected = ship.id === selectedShip;
                  return (
                    <button
                      key={ship.id}
                      type="button"
                      onClick={() => onSelectShip(ship.id)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                        selected
                          ? 'bg-[#13233A] border-amber-400/90'
                          : 'bg-[#0E1A2B] border-slate-800 hover:border-slate-700 hover:bg-[#111F33]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <ShipSilhouette shipId={ship.id} className="w-10 h-10 shrink-0" />
                        <span
                          className={`text-xs font-semibold ${
                            selected ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        >
                          {selected ? '선택됨' : ship.role}
                        </span>
                      </div>

                      <div className="font-semibold text-sm text-slate-100">{ship.name}</div>
                      <div className="text-xs text-slate-400 mt-0.5">{ship.role}</div>

                      <div className="mt-3 space-y-1.5">
                        <StatRow label="화력" value={ship.stats.firepower} active={selected} />
                        <StatRow label="기동" value={ship.stats.speed} active={selected} />
                        <StatRow label="범위" value={ship.stats.spread} active={selected} />
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {activeShip.description}
              </p>
            </div>

            {/* Difficulty & Launch Row */}
            <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <span>난이도 선택</span>
                  <span className="text-xs font-normal text-slate-400">· {activeDiff.summary}</span>
                </div>
                <div
                  className="inline-flex items-center gap-1 p-1 bg-[#0E1A2B] border border-slate-800 rounded-lg"
                  role="group"
                  aria-label="난이도 선택"
                >
                  {DIFFICULTY_LIST.map((diff) => {
                    const active = diff.id === selectedDifficulty;
                    return (
                      <button
                        key={diff.id}
                        type="button"
                        onClick={() => onSelectDifficulty(diff.id)}
                        className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          active
                            ? 'bg-slate-100 text-slate-950'
                            : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {diff.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={onStartGame}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.99] rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>게임 시작</span>
              </button>
            </div>
          </section>

          {/* Right Column: Key Art Showcase + Controls + High Scores */}
          <aside className="lg:col-span-5 flex flex-col gap-5">
            {/* Key Art Frame */}
            <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0E1A2B] aspect-[4/3] lg:flex-1 lg:aspect-auto min-h-[240px]">
              {!imageError ? (
                <img
                  src={KEY_ART_SRC}
                  alt="궤도 상공을 비행하는 스카이 스트라이커 전투기"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0F2038] via-[#0B1628] to-[#08111E] flex flex-col items-center justify-center p-6 text-center">
                  <ShipSilhouette shipId={selectedShip} className="w-20 h-20 mb-3" />
                  <span className="font-display text-lg font-bold text-slate-200">
                    스카이 스트라이커
                  </span>
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#08111E] via-[#08111E]/75 to-transparent p-5">
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span>이동: WASD · 방향키 · 드래그</span>
                  <span aria-hidden="true">/</span>
                  <span>특수 폭탄: X · 우클릭</span>
                  <span aria-hidden="true">/</span>
                  <span>정밀 회피: Shift</span>
                </div>
              </div>
            </div>

            {/* Local High Scores */}
            <div className="rounded-xl border border-slate-800 bg-[#0E1A2B] p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-slate-100">최고 기록</h2>
                </div>
                <span className="text-xs text-slate-400">이 브라우저에 저장됨</span>
              </div>

              {records.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  아직 기록이 없습니다. 첫 출격으로 최고 점수를 세워보세요.
                </p>
              ) : (
                <ol className="divide-y divide-slate-800/80">
                  {records.map((rec, index) => (
                    <li
                      key={rec.id}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-mono font-bold w-4 tabular-nums ${
                            index === 0 ? 'text-amber-400' : 'text-slate-500'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="text-slate-200 font-medium truncate">
                          {SHIPS[rec.shipId]?.name ?? rec.shipId}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          {DIFFICULTIES[rec.difficulty]?.label ?? rec.difficulty} · W{rec.wave}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-100 tabular-nums shrink-0">
                        {rec.score.toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function StatRow({
  label,
  value,
  active,
}: {
  label: string;
  value: number;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-slate-400 w-7 shrink-0">{label}</span>
      <div className="flex-1 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-1.5 flex-1 rounded-xs ${
              step <= value
                ? active
                  ? 'bg-amber-400'
                  : 'bg-slate-400'
                : 'bg-slate-800'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
