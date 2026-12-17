# TallyJibe

TallyJibe is a debt and credit simulator from Loud Feed Inc. DBA podCOINai℠. Replay the debt cycles that toppled Chinese dynasties, test reforms like interest caps and amnesties, and see who prospers. Guided by the 2026 AI Bill of Rights, it shows how fair credit rules can float everyone's boat.

This is the **phase 1 classroom release** described in the TallyJibe spec. It is a web app that runs entirely in the visitor's browser and works offline after the first visit. Its home is **https://tallyjibe.app**.

![The village dashboard](docs/village.png)

## What's in this release

- **Sandbox.** Two scenarios: the *Crisis of the Western Han* (lenders already hold much of the land) and *The dynastic cycle* (300 years from a fair start). Play, pause or step one season at a time.
- **Eight levers from Chinese practice, plus an amnesty.** State loan agency (Wang Mang, 9 AD), interest cap, interest stops at principal, public granary, famine relief, collateral protections, temple endowment, and the 2026 AI Bill of Rights (rights 1 to 6). Debt amnesties can cancel loans past principal, the poorest fifth's debts or all private debts, and return seized fields.
- **Two headline numbers.** The *effective extraction rate* (the share of what families produce that leaves them as tax, rent and interest) and *Boats Floated* (the share of households at least as well off as at the first harvest, for everyone and for the poorest fifth).
- **The council.** The Minister, the Village Elder and the Lender propose and argue. Every proposal comes with an opposing view and a forecast of 12 possible futures over five years, run in a background worker. Only a person can press Adopt.
- **The Tally ledger.** Every loan has two matching halves with SHA-256 fingerprints. *Check the fit* shows when one half has been altered, and each tally shows what the borrower would owe under the Bill of Rights.
- **Rights and tripwires.** Rights 1 to 6 as checks in the rules engine, each with a measurable tripwire.
- **Amendments.** Draft a proposed amendment to the 2026 AI Bill of Rights, attach the current run as evidence, and copy it for public comment.
- **Story mode.** One class period as Household 57, from a father's funeral to a seat on the council, ending with what the other choices would have done.
- **Revolt and renewal.** When unrest outruns the state, an uprising can replace the dynasty, cancel debts and open a constitution screen where you pick the new rules.

Every run is seeded: the same seed and the same choices give the same result on any device. Runs and amendment drafts are kept on the visitor's device only.

<p>
  <img src="docs/council.png" alt="The council chamber" width="62%">
  <img src="docs/story.png" alt="Story mode on a phone" width="30%">
</p>

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or later.

```sh
npm install
npm run dev        # open the address it prints
npm test           # the engine's tests
npm run build      # production build in dist/
```

Two scripts help tune and compare the model:

```sh
npm run calibrate -- dynastic-cycle 150 a,b,c norevolt   # how one run evolves, decade by decade
npm run compare -- western-han 30                          # policy packages on the same seeds
```

## Put it on tallyjibe.app with Cloudflare

The app is static, so it deploys as a Cloudflare Worker that only serves files. `wrangler.jsonc` already names the Worker `tallyjibe`, points it at the `dist/` build and attaches the custom domain `tallyjibe.app`. Because the domain is registered with Cloudflare, Cloudflare creates the DNS record and the HTTPS certificate itself when the domain is attached. That matters because `.app` addresses only work over HTTPS. Serving static files from a Worker is free.

If `tallyjibe.app` already has DNS records, for example a parking page, remove them first, or the domain may fail to attach.

### Option A: deploy from GitHub (recommended)

1. In the Cloudflare dashboard, go to **Workers & Pages**, choose **Create**, then **Import a repository**, and pick `podCOINai/tally`.
2. Set the build command to `npm run build` and the deploy command to `npx wrangler deploy`. Leave the root directory as the repository root.
3. Save and deploy. After the first build, check the Worker's `*.workers.dev` address, then confirm **Settings → Domains & Routes** lists `tallyjibe.app`.

From then on, every push to `main` builds and deploys the app.

### Option B: deploy from a computer

```sh
npx wrangler login   # opens a Cloudflare sign-in in your browser, once
npm run deploy       # builds, then publishes to tallyjibe.app
```

Use `npm run deploy:dry-run` to check the configuration without publishing.

### tallyjibe.com

The spec leaves open which domain serves the app and which serves a home page. Until that's decided, the simplest choice is a Cloudflare redirect rule that sends every `tallyjibe.com` address to `https://tallyjibe.app`. To serve the app on both instead, add a second entry to `routes` in `wrangler.jsonc`.

## How the code is organized

```
src/engine/        the simulation, with no browser code, so it runs in tests, workers and scripts
  sim.ts           one season at a time: harvests, rent and tax, borrowing, interest, foreclosure, grievance, revolt
  scenarios.ts     default parameters and the two scenarios (the Western Han back-story is generated, then the run starts)
  metrics.ts       extraction rate, Boats Floated, land shares, Gini and the other measures
  rights.ts        rights 1 to 6 as checks with tripwires
  ledger.ts        split tallies, fingerprints and the fit check
  advisors.ts      the council's proposals and opposing views
  forecast.ts      paired futures with and without a change
  story.ts         Story mode's five chapters
  engine.test.ts   the tests
src/app/           the React interface
  forecast.worker.ts  runs forecasts off the main thread
public/            icons, web app manifest, offline service worker and security headers
scripts/           calibration and comparison scripts
wrangler.jsonc     Cloudflare deploy settings
```

The spec calls for a Rust engine compiled to WebAssembly. This release keeps the engine in TypeScript behind the same plain-data interface, so the build needs only Node.js on Cloudflare. The engine can move to Rust later without changing the app.

## The model, briefly

240 households farm about 690 fields. Each season families eat, earn and, at the autumn harvest, pay tax on land they own or half the harvest as rent on land they don't. When grain runs short, or a funeral or illness strikes, they borrow from the cheapest source they can reach: the public granary, the state agency or the temple if those exist, otherwise private lenders at around 4% to 6% a month, compounding. Loans unpaid for two harvests lead to foreclosure: pledged fields first, then other land, then tools, then, under the harshest rules, bondage. Lost land concentrates with lenders, who capture officials and shift taxes onto families who still own land. Grievance rises with extraction, lost land, bondage and hunger, and falls under a government people trust. When unrest outruns the state's legitimacy and capacity, an uprising can follow.

With no restraint on lenders, the default parameters carry extraction from about 3% to roughly a third of output over several generations. Every parameter is a starting value to question, not a settled fact. See `DEFAULT_PARAMS` in `src/engine/scenarios.ts`.

## Caveats

- TallyJibe is a simplified model for learning and testing rules. It doesn't forecast any real economy.
- David Graeber's *Debt: The First 5,000 Years* is a popular, interpretive history. Figures such as the 3% to 50% extraction claim from Wang Mang's proclamations are contested.
- Nothing here is financial or legal advice. Any pilot that lends real money needs licensing and fair-lending review where it operates.

## Ownership and license

TallyJibe™ is a trademark of Loud Feed Inc. DBA podCOINai℠, which owns the code and the domains tallyjibe.com and tallyjibe.app. The code is released under the GNU General Public License, version 3; see [LICENSE](LICENSE). Part of the RAISE the Tide family of tools at [raisethetide.app](https://raisethetide.app).
