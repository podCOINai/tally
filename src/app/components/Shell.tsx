import { useRef, useState, type ReactNode } from 'react';
import { SCENARIOS, displayYear, generateProposals, seasonName, type ScenarioId } from '../../engine';
import { useStore, type Speed } from '../store';
import { Logo } from './Logo';
import { Dialog } from './Dialog';
import { ConstitutionDialog } from './ConstitutionDialog';

export type Route = 'village' | 'council' | 'ledger' | 'rights' | 'amendments' | 'about';

const NAV: { route: Route; label: string }[] = [
  { route: 'village', label: 'Village' },
  { route: 'council', label: 'Council' },
  { route: 'ledger', label: 'Tally ledger' },
  { route: 'rights', label: 'Rights and tripwires' },
  { route: 'amendments', label: 'Amendments' },
  { route: 'about', label: 'About' },
];

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { world: w, playing, play, pause, step, speed, setSpeed } = useStore();
  const [newRunOpen, setNewRunOpen] = useState(false);
  const proposals = generateProposals(w).length;
  const year = displayYear(w);
  const done = w.ended || w.pendingConstitution;
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href="#/village" aria-label="TallyJibe home">
          <Logo />
          <span className="wordmark">TallyJibe</span>
        </a>
        <div className="runinfo">
          <strong>{w.scenarioName}</strong>
          <span>
            Seed “{w.seed}” · {w.households.length} households · Year {year}, {seasonName(w.season)}
            {w.dynasty > 1 ? ` · Dynasty ${w.dynasty}` : ''}
          </span>
        </div>
        <span className="badge">Sandbox</span>
        <div className="actions">
          <label className="sr-only" htmlFor="speed">
            Speed
          </label>
          <select
            id="speed"
            value={speed}
            onChange={(e) => setSpeed(e.target.value as Speed)}
            style={{ width: 'auto', minHeight: 44, background: 'transparent', color: '#fff', borderColor: '#8fa8c0' }}
          >
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
          <button type="button" className="btn btn-ghost-dark" onClick={() => step(1)} disabled={done || playing}>
            Step one season
          </button>
          <button type="button" className="btn btn-ghost-dark" onClick={() => step(4)} disabled={done || playing}>
            Step a year
          </button>
          <button type="button" className="btn btn-gold" onClick={playing ? pause : play} disabled={done && !playing}>
            {playing ? 'Pause' : w.ended ? 'Run ended' : 'Play'}
          </button>
          <button type="button" className="btn btn-ghost-dark" onClick={() => setNewRunOpen(true)}>
            New run
          </button>
          <a className="btn btn-ghost-dark" href="#/story">
            Story mode
          </a>
        </div>
      </header>
      <div className="layout">
        <nav className="sidenav" aria-label="Screens">
          {NAV.map((n) => (
            <a key={n.route} className="navlink" href={`#/${n.route}`} aria-current={route === n.route ? 'page' : undefined}>
              {n.label}
              {n.route === 'council' && proposals > 0 ? <span className="navcount" aria-label={`${proposals} proposals`}>{proposals}</span> : null}
            </a>
          ))}
          <p className="tm">TallyJibe™ is a trademark of Loud Feed Inc. DBA podCOINai℠ · tallyjibe.app</p>
        </nav>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
      <p className="sr-only" aria-live="polite">
        {playing ? '' : `Year ${year}, ${seasonName(w.season)}`}
      </p>
      {newRunOpen ? <NewRunDialog onClose={() => setNewRunOpen(false)} /> : null}
      {w.pendingConstitution ? <ConstitutionDialog /> : null}
    </>
  );
}

function NewRunDialog({ onClose }: { onClose: () => void }) {
  const { newRun, world, exportRun, importRun } = useStore();
  const [scenario, setScenario] = useState<ScenarioId>(world.scenarioId === 'story' ? 'western-han' : (world.scenarioId as ScenarioId));
  const [seed, setSeed] = useState(world.seed);
  const info = SCENARIOS.find((s) => s.id === scenario)!;
  const [years, setYears] = useState(info.defaultYears);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog title="Start a new run" onClose={onClose}>
      <div className="radios" role="radiogroup" aria-label="Scenario">
        {SCENARIOS.map((s) => (
          <label key={s.id} className="radio">
            <input
              type="radio"
              name="scenario"
              checked={scenario === s.id}
              onChange={() => {
                setScenario(s.id);
                setYears(s.defaultYears);
              }}
            />
            <span>
              <strong>{s.name}</strong>
              <small>{s.description}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="row">
        <label className="field grow">
          Seed (the same seed and choices give the same run)
          <input type="text" value={seed} onChange={(e) => setSeed(e.target.value)} />
        </label>
        <label className="field" style={{ flex: '0 1 160px' }}>
          Years
          <select value={years} onChange={(e) => setYears(Number(e.target.value))}>
            {[50, 100, 200, 300].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? <p className="red">{error}</p> : null}
      <div className="buttons" style={{ justifyContent: 'space-between' }}>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn" onClick={exportRun}>
            Save this run as a file
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            Open a saved run
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const err = await importRun(f);
              if (err) setError(err);
              else onClose();
            }}
          />
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              // Let the button repaint before generating the back-story.
              setTimeout(() => {
                newRun({ scenario, seed: seed.trim() || 'tally', years });
                onClose();
              }, 30);
            }}
          >
            {busy ? 'Generating the back-story…' : 'Start'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
