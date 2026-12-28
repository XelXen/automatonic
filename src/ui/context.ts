import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Game } from '../game/game';

export const GameContext = createContext<Game | null>(null);

export function useGame(): Game {
  return useContext(GameContext)!;
}
