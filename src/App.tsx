import { useCallback, useState } from 'react';
import { GameView } from './components/GameView';
import { TitleScreen } from './components/TitleScreen';
import { GameOverStats } from './game/engine';
import { sound } from './game/sound';
import { loadScoreRecords, saveScoreRecord } from './game/storage';
import { DifficultyId, GameState, ScoreRecord, ShipId } from './game/types';

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [selectedShip, setSelectedShip] = useState<ShipId>('falcon');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('normal');
  const [runKey, setRunKey] = useState(1);
  const [muted, setMuted] = useState(() => sound.isMuted());
  const [records, setRecords] = useState<ScoreRecord[]>(() => loadScoreRecords());
  const [gameOverStats, setGameOverStats] = useState<GameOverStats | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleStartGame = useCallback(() => {
    sound.unlock();
    sound.playClick();
    setGameOverStats(null);
    setIsNewBest(false);
    setRunKey((k) => k + 1);
    setGameState('PLAYING');
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') {
        sound.playClick();
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        sound.playClick();
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  const handleRestart = useCallback(() => {
    sound.unlock();
    sound.playClick();
    setGameOverStats(null);
    setIsNewBest(false);
    setRunKey((k) => k + 1);
    setGameState('PLAYING');
  }, []);

  const handleBackToTitle = useCallback(() => {
    sound.playClick();
    setGameOverStats(null);
    setIsNewBest(false);
    setRecords(loadScoreRecords());
    setGameState('TITLE_MENU');
  }, []);

  const handleGameOver = useCallback((stats: GameOverStats) => {
    const saved = saveScoreRecord(stats);
    setRecords(saved.records);
    setIsNewBest(saved.isNewBest);
    setGameOverStats(stats);
    setGameState('GAME_OVER');
  }, []);

  if (gameState === 'TITLE_MENU') {
    return (
      <TitleScreen
        selectedShip={selectedShip}
        selectedDifficulty={selectedDifficulty}
        records={records}
        muted={muted}
        onSelectShip={(id) => {
          sound.unlock();
          sound.playClick();
          setSelectedShip(id);
        }}
        onSelectDifficulty={(id) => {
          sound.unlock();
          sound.playClick();
          setSelectedDifficulty(id);
        }}
        onToggleMute={handleToggleMute}
        onStartGame={handleStartGame}
      />
    );
  }

  return (
    <GameView
      gameState={gameState}
      shipId={selectedShip}
      difficulty={selectedDifficulty}
      runKey={runKey}
      muted={muted}
      gameOverStats={gameOverStats}
      isNewBest={isNewBest}
      onToggleMute={handleToggleMute}
      onTogglePause={handleTogglePause}
      onRestart={handleRestart}
      onBackToTitle={handleBackToTitle}
      onGameOver={handleGameOver}
    />
  );
}
