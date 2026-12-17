import { useState } from 'react';
import { STORY_CHAPTERS, choose, sceneFor, startStory, type StoryState } from '../../engine';
import { Logo } from '../components/Logo';

function Scenery() {
  return (
    <svg viewBox="0 0 360 110" width="100%" aria-hidden="true">
      <circle cx="310" cy="26" r="16" fill="#fdecc5" stroke="#f2b134" strokeWidth="2.5" />
      <path d="M30 70 L65 42 L100 70" fill="none" stroke="#2f6e74" strokeWidth="3" strokeLinejoin="round" />
      <rect x="40" y="70" width="50" height="34" fill="none" stroke="#2f6e74" strokeWidth="3" />
      <rect x="58" y="80" width="13" height="24" fill="#f2b134" stroke="#2f6e74" strokeWidth="2" />
      {[60, 76, 92].map((y) => (
        <line key={y} x1="140" x2="330" y1={y} y2={y} stroke="#8fc6a0" strokeWidth="2.5" />
      ))}
      {[160, 200, 240, 280, 320].map((x) => (
        <line key={x} x1={x} x2={x} y1="76" y2="92" stroke="#5f9c6e" strokeWidth="2.5" />
      ))}
      <path d="M0 104 C30 94 50 114 80 104 S130 94 160 104 S210 114 240 104 S290 94 320 104 S350 112 360 106" fill="none" stroke="#2f6e74" strokeWidth="3" />
    </svg>
  );
}

export function Story() {
  const [state, setState] = useState<StoryState>(() => startStory());
  const [busy, setBusy] = useState(false);
  const [showOutcome, setShowOutcome] = useState(false);
  const scene = sceneFor(state);
  const pick = (id: string) => {
    setBusy(true);
    setTimeout(() => {
      const next = choose(state, id);
      setState(next);
      setShowOutcome(Boolean(next.outcome) && id !== 'restart');
      setBusy(false);
      window.scrollTo({ top: 0 });
    }, 20);
  };
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/village" aria-label="TallyJibe: back to Sandbox">
          <Logo />
          <span className="wordmark">TallyJibe</span>
        </a>
        <span className="badge">Story mode</span>
        <div className="actions">
          <a className="btn btn-ghost-dark" href="#/village">
            Open the Sandbox
          </a>
        </div>
      </header>
      <div className="story-wrap">
        <main className="phone" id="main" aria-live="polite" aria-busy={busy}>
          <div className="when">
            <span>TallyJibe · {scene.when}</span>
          </div>
          <div className="progress" aria-hidden="true">
            <div style={{ width: `${(scene.chapter / STORY_CHAPTERS) * 100}%` }} />
          </div>
          {showOutcome && state.outcome ? (
            <>
              <h1>What happened</h1>
              <div className="outcome">
                {state.outcome.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
              <button type="button" className="btn btn-primary" onClick={() => setShowOutcome(false)}>
                Continue
              </button>
            </>
          ) : (
            <>
              <Scenery />
              <span className="role">{scene.role}</span>
              <h1>{scene.title}</h1>
              {scene.body.map((b, i) => (
                <p key={i}>{b}</p>
              ))}
              <div className="stats3" style={{ marginTop: 0, gridTemplateColumns: 'repeat(3, 1fr)' }}>
                {scene.stats.map((s) => (
                  <div key={s.label} className="stat" style={{ background: '#fff', border: '1px solid var(--line)' }}>
                    <span>{s.label}</span>
                    <strong>{s.value}</strong>
                  </div>
                ))}
              </div>
              {scene.comparison && scene.comparison.length ? (
                <div className="table-wrap">
                  <table className="compare-table">
                    <thead>
                      <tr>
                        <th>Council’s choice</th>
                        <th>Extraction</th>
                        <th>Floated</th>
                        <th>Uprising</th>
                        <th>Your family</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scene.comparison.map((r) => (
                        <tr key={r.label} className={r.yours ? 'yours' : undefined}>
                          <td>
                            {r.label}
                            {r.yours ? ' (yours)' : ''}
                          </td>
                          <td>{r.eer}</td>
                          <td>{r.floated}</td>
                          <td>{r.revolt}</td>
                          <td>{r.family}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {scene.reflection ? (
                <div className="outcome">
                  <strong>Talk it over</strong>
                  <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {scene.reflection.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ol>
                </div>
              ) : null}
              <h2 style={{ fontSize: 17 }}>{scene.chapter < 4 ? 'What do you do?' : ' '}</h2>
              <div className="col" style={{ gap: 10 }}>
                {scene.choices.map((c) => (
                  <button key={c.id} type="button" className="choice" onClick={() => pick(c.id)} disabled={busy}>
                    <strong>{c.label}</strong>
                    <span>{c.detail}</span>
                  </button>
                ))}
              </div>
              {busy ? (
                <p className="muted small" role="status">
                  Years pass…
                </p>
              ) : null}
            </>
          )}
        </main>
      </div>
    </>
  );
}
