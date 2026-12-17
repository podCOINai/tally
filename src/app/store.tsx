import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  applyAction,
  applyConstitution,
  createWorld,
  stepSeason,
  type Action,
  type ConstitutionLand,
  type ScenarioId,
  type World,
} from '../engine';

export type Speed = 'slow' | 'normal' | 'fast';
const SPEED_MS: Record<Speed, number> = { slow: 900, normal: 350, fast: 60 };
const STORAGE_KEY = 'tallyjibe:run:v1';

export interface RunConfig {
  scenario: ScenarioId;
  seed: string;
  years: number;
}

export const DEFAULT_RUN: RunConfig = { scenario: 'western-han', seed: 'chang-an', years: 50 };

interface Store {
  world: World;
  version: number;
  playing: boolean;
  speed: Speed;
  step: (n?: number) => void;
  play: () => void;
  pause: () => void;
  setSpeed: (s: Speed) => void;
  newRun: (cfg: RunConfig) => void;
  adopt: (action: Action, description?: string) => void;
  resolveConstitution: (land: ConstitutionLand, adoptRights: boolean) => void;
  exportRun: () => void;
  importRun: (file: File) => Promise<string | null>;
  touch: () => void;
}

const Ctx = createContext<Store | null>(null);

function loadSaved(): World | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const w = JSON.parse(raw) as World;
    return w && w.version === 1 && Array.isArray(w.households) ? w : null;
  } catch {
    return null;
  }
}

function save(w: World) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(w));
  } catch {
    /* storage full or unavailable: the run still works, it just won't be remembered */
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const worldRef = useRef<World | null>(null);
  if (worldRef.current == null) {
    worldRef.current = loadSaved() ?? createWorld(DEFAULT_RUN.scenario, DEFAULT_RUN.seed, { years: DEFAULT_RUN.years });
  }
  const [version, setVersion] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>('normal');
  const touch = useCallback(() => setVersion((v) => v + 1), []);

  const step = useCallback(
    (n = 1) => {
      const w = worldRef.current!;
      for (let i = 0; i < n && !w.ended && !w.pendingConstitution; i++) stepSeason(w);
      touch();
    },
    [touch],
  );

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const w = worldRef.current!;
      if (w.ended || w.pendingConstitution) {
        setPlaying(false);
        return;
      }
      stepSeason(w);
      touch();
    }, SPEED_MS[speed]);
    return () => window.clearInterval(id);
  }, [playing, speed, touch]);

  // Remember the run between visits, on this device only.
  useEffect(() => {
    if (playing) return;
    const id = window.setTimeout(() => save(worldRef.current!), 400);
    return () => window.clearTimeout(id);
  }, [version, playing]);

  const store = useMemo<Store>(
    () => ({
      world: worldRef.current!,
      version,
      playing,
      speed,
      step,
      play: () => {
        const w = worldRef.current!;
        if (!w.ended && !w.pendingConstitution) setPlaying(true);
      },
      pause: () => setPlaying(false),
      setSpeed,
      newRun: (cfg) => {
        setPlaying(false);
        worldRef.current = createWorld(cfg.scenario, cfg.seed || 'tally', { years: cfg.years });
        touch();
      },
      adopt: (action, description) => {
        applyAction(worldRef.current!, action, description);
        touch();
      },
      resolveConstitution: (land, rights) => {
        applyConstitution(worldRef.current!, land, rights);
        touch();
      },
      exportRun: () => {
        const w = worldRef.current!;
        const blob = new Blob([JSON.stringify(w)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `tallyjibe-${w.scenarioId}-${w.seed}-year-${Math.floor((w.season - w.startSeason) / 4) + 1}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      },
      importRun: async (file) => {
        try {
          const w = JSON.parse(await file.text()) as World;
          if (!w || w.version !== 1 || !Array.isArray(w.households)) return 'That file is not a TallyJibe run.';
          setPlaying(false);
          worldRef.current = w;
          touch();
          return null;
        } catch {
          return 'That file could not be read.';
        }
      },
      touch,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, playing, speed, step, touch],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
