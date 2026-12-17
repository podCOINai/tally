export function About() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>About TallyJibe</h1>
          <p>A debt and credit simulator guided by the 2026 AI Bill of Rights. This is the phase 1 classroom release.</p>
        </div>
      </div>
      <section className="card prose">
        <h2>What it does</h2>
        <p>
          TallyJibe lets you run a village’s debt and credit economy and watch whether it floats every boat or drains a few into the hands of lenders. It models
          the cycle David Graeber describes for medieval China in <em>Debt: The First 5,000 Years</em>: a disaster or a funeral sends a family to a lender, the
          lender takes the land, the share of the harvest carried off by others climbs, unrest builds, and either the government reforms credit or an uprising
          replaces it.
        </p>
        <ul>
          <li>
            <strong>Sandbox:</strong> the Crisis of the Western Han and the dynastic cycle, eight levers drawn from Chinese practice, and an amnesty.
          </li>
          <li>
            <strong>Story mode:</strong> one class period as Household 57, ending with what the other choices would have done.
          </li>
          <li>
            <strong>The council:</strong> the Minister, the Village Elder and the Lender propose and argue; only you can adopt a rule.
          </li>
          <li>
            <strong>The Tally ledger:</strong> every loan has two matching halves with fingerprints, so a changed record shows.
          </li>
          <li>
            <strong>Rights 1 to 6</strong> of the 2026 AI Bill of Rights as checks with tripwires, and a way to propose amendments.
          </li>
        </ul>
        <h2>The two numbers</h2>
        <p>
          The <strong>effective extraction rate</strong> is the share of what families produce that leaves them as tax, rent and interest. <strong>Boats Floated</strong>{' '}
          is the share of households at least as well off as at the run’s first harvest, for everyone and for the poorest fifth.
        </p>
        <h2>Privacy</h2>
        <p>
          Everything runs in your browser. Your run and your amendment drafts are kept on this device only, and nothing is sent anywhere unless you save a file
          and share it yourself.
        </p>
        <h2>Caveats</h2>
        <ul>
          <li>
            TallyJibe is a simplified model for learning and testing rules. It doesn’t forecast any real economy. Every parameter is a starting value, not a
            settled fact.
          </li>
          <li>
            Graeber’s book is a popular, interpretive history. Figures such as the 3% to 50% extraction claim from Wang Mang’s proclamations are contested. With no
            restraint on lenders, the default parameters carry extraction from about 3% to roughly a third of output over several generations.
          </li>
          <li>Nothing here is financial or legal advice. Any pilot that lends real money needs licensing and fair-lending review where it operates.</li>
        </ul>
        <h2>Sources</h2>
        <ul>
          <li>David Graeber, Debt: The First 5,000 Years (2011), chapter 10, “The Middle Ages.”</li>
          <li>White House Office of Science and Technology Policy, Blueprint for an AI Bill of Rights (2022).</li>
          <li>
            John Oliver’s 2016 medical debt purchase:{' '}
            <a href="https://www.cnbc.com/2016/06/06/john-oliver-takes-a-14m-bite-out-of-medical-debt.html" rel="noopener noreferrer" target="_blank">
              CNBC
            </a>
            .
          </li>
        </ul>
        <h2>Ownership and license</h2>
        <p>
          TallyJibe™ is a trademark of Loud Feed Inc. DBA podCOINai℠. The code is © Loud Feed Inc. and released under the GNU General Public License, version 3.{' '}
          <a href="https://github.com/podCOINai/tally" rel="noopener noreferrer" target="_blank">
            Source code on GitHub
          </a>
          . Part of the RAISE the Tide family of tools at{' '}
          <a href="https://raisethetide.app" rel="noopener noreferrer" target="_blank">
            raisethetide.app
          </a>
          .
        </p>
      </section>
    </>
  );
}
