// Prints how a run evolves, to tune the default parameters against the source's narrative:
// with no restraint, extraction should climb from about 3% toward 50% within a few generations.
import { createWorld } from '../src/engine/scenarios';
import { stepSeasons } from '../src/engine/sim';
import { headline, landShares } from '../src/engine/metrics';

const scenario = (process.argv[2] ?? 'dynastic-cycle') as 'dynastic-cycle' | 'western-han';
const years = Number(process.argv[3] ?? 120);
const seeds = (process.argv[4] ?? 'a,b,c').split(',');
const revolts = process.argv[5] !== 'norevolt';
for (const seed of seeds) {
  const t0 = Date.now();
  const w = createWorld(scenario, seed, { years, params: { revoltsEnabled: revolts } });
  const rows: string[] = [];
  for (let y = 0; y < years && !w.ended; y += 10) {
    stepSeasons(w, 40, { autoConstitution: 'return' });
    const h = headline(w);
    rows.push(
      `y${String(h.year).padStart(3)} eer ${(h.eer * 100).toFixed(0).padStart(2)}% lend ${(landShares(w).lenders * 100).toFixed(0).padStart(2)}% bfi ${(h.bfi * 100).toFixed(0).padStart(3)}/${(h.bfiPoorest * 100).toFixed(0).padStart(3)} ten ${h.tenancyHouseholds} bond ${h.bondedHouseholds} unrest ${h.unrest.toFixed(2)} odds ${(h.uprisingOdds*100).toFixed(0)}% mand ${h.mandate.toFixed(0)} cap ${w.state.capacity.toFixed(0)} tre ${h.treasury.toFixed(0)} open ${h.openTallies} revolts ${w.revolts}/${w.regimeChanges} lenders ${w.lenders.map(l=>l.capital.toFixed(0)).join('/')}`,
    );
  }
  console.log(`--- ${scenario} seed ${seed} (${Date.now() - t0} ms)`);
  console.log(rows.join('\n'));
}
