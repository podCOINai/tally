import { useState } from 'react';
import type { ConstitutionLand } from '../../engine';
import { useStore } from '../store';
import { Dialog } from './Dialog';

const LAND: { id: ConstitutionLand; label: string; detail: string }[] = [
  { id: 'keep', label: 'Keep holdings as they are', detail: 'Lenders keep the fields they hold' },
  { id: 'return', label: 'Return fields to the families who farm them', detail: 'Every lender-held field goes to its farmer' },
  { id: 'cap', label: 'Return fields and cap holdings', detail: 'No family holds more than four fields; the rest goes to the landless' },
];

/** After a successful revolt, a person chooses the rules the new order will live by. */
export function ConstitutionDialog() {
  const { resolveConstitution, world } = useStore();
  const [land, setLand] = useState<ConstitutionLand>('return');
  const [rights, setRights] = useState(world.levers.billOfRights);
  return (
    <Dialog title="Write the rules the new order will live by">
      <div className="hero">
        <span className="eyebrow">An uprising has replaced the dynasty</span>
        <p>
          Every debt has been cancelled and bonded families are free. The new government starts with a strong mandate and almost no capacity. What you choose
          now decides whether the cycle repeats.
        </p>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>Land</legend>
        <div className="col" style={{ gap: 8 }}>
          {LAND.map((l) => (
            <label key={l.id} className="radio">
              <input type="radio" name="land" checked={land === l.id} onChange={() => setLand(l.id)} />
              <span>
                <strong>{l.label}</strong>
                <small>{l.detail}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="radio">
        <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
        <span>
          <strong>Adopt rights 1 to 6 of the 2026 AI Bill of Rights</strong>
          <small>Limits on what debt can cost, automatic relief, a fresh start, and no seizing a family’s last field</small>
        </span>
      </label>
      <div className="buttons">
        <button type="button" className="btn btn-primary" onClick={() => resolveConstitution(land, rights)}>
          Adopt the constitution
        </button>
      </div>
    </Dialog>
  );
}
