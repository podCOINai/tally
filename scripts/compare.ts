// Compares rule sets on the same seeds: does a package lower extraction and float more boats without a revolt?
import { createWorld } from '../src/engine/scenarios';
import { setLevers, stepSeasons, declareAmnesty } from '../src/engine/sim';
import { headline, landShares } from '../src/engine/metrics';
import type { Levers } from '../src/engine/types';

const scenario = (process.argv[2] ?? 'western-han') as 'western-han' | 'dynastic-cycle';
const years = Number(process.argv[3] ?? 50);
const seeds = (process.argv[4] ?? 's1,s2,s3,s4,s5,s6').split(',');
const packages: Record<string, { levers: Partial<Levers>; amnesty?: boolean }> = {
  none: { levers: {} },
  agency: { levers: { stateLoanAgency: true } },
  granaryRelief: { levers: { granary: true, famineRelief: true } },
  cap15: { levers: { interestCapAnnual: 0.15 } },
  stop1x: { levers: { stopAtPrincipal: 1 } },
  protections: { levers: { collateralProtections: true } },
  endowment: { levers: { endowment: true } },
  wangMang: { levers: { stateLoanAgency: true, granary: true, famineRelief: true, collateralProtections: true } },
  rights: { levers: { billOfRights: true } },
  rightsPlus: { levers: { billOfRights: true, stateLoanAgency: true, granary: true, endowment: true } },
  amnestyPast: { levers: {}, amnesty: true },
  agencyAmnesty: { levers: { stateLoanAgency: true }, amnesty: true },
  rightsAgencyAmnesty: { levers: { billOfRights: true, stateLoanAgency: true }, amnesty: true },
  fullReform: { levers: { billOfRights: true, stateLoanAgency: true, granary: true, famineRelief: true, endowment: true }, amnesty: true },
};
for (const [name, pkg] of Object.entries(packages)) {
  let eer = 0, bfi = 0, poor = 0, revolts = 0, regimes = 0, lend = 0, tre = 0;
  const t0 = Date.now();
  for (const seed of seeds) {
    const w = createWorld(scenario, seed, { years });
    stepSeasons(w, 4, { autoConstitution: 'return' }); // adopt after the first harvest sets the baseline
    setLevers(w, pkg.levers);
    if (pkg.amnesty) declareAmnesty(w, (process.env.SCOPE as 'all') ?? 'pastPrincipal', true);
    stepSeasons(w, (years - 1) * 4, { autoConstitution: 'return' });
    const h = headline(w);
    eer += h.eer; bfi += h.bfi; poor += h.bfiPoorest; revolts += w.revolts; regimes += w.regimeChanges; lend += landShares(w).lenders; tre += w.state.treasury;
  }
  const n = seeds.length;
  console.log(`${name.padEnd(14)} eer ${(eer/n*100).toFixed(0).padStart(3)}%  bfi ${(bfi/n*100).toFixed(0).padStart(3)}% poorest ${(poor/n*100).toFixed(0).padStart(3)}%  lenders ${(lend/n*100).toFixed(0).padStart(3)}%  revolts ${(revolts/n).toFixed(1)} regime ${(regimes/n).toFixed(1)} treasury ${(tre/n).toFixed(0)}  (${Date.now()-t0} ms)`);
}
