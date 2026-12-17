import { useEffect, useState } from 'react';
import { StoreProvider } from './store';
import { Shell, type Route } from './components/Shell';
import { Village } from './screens/Village';
import { Council } from './screens/Council';
import { Ledger } from './screens/Ledger';
import { Rights } from './screens/Rights';
import { Amendments } from './screens/Amendments';
import { Story } from './screens/Story';
import { About } from './screens/About';

const ROUTES = ['village', 'council', 'ledger', 'rights', 'amendments', 'about', 'story'] as const;
type AnyRoute = (typeof ROUTES)[number];

function readRoute(): AnyRoute {
  const r = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return (ROUTES as readonly string[]).includes(r) ? (r as AnyRoute) : 'village';
}

const TITLES: Record<AnyRoute, string> = {
  village: 'Village',
  council: 'Council chamber',
  ledger: 'Tally ledger',
  rights: 'Rights and tripwires',
  amendments: 'Amend the 2026 AI Bill of Rights',
  about: 'About',
  story: 'Story mode',
};

export function App() {
  const [route, setRoute] = useState<AnyRoute>(readRoute);
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      document.getElementById('main')?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    document.title = `${TITLES[route]} · TallyJibe`;
  }, [route]);
  if (route === 'story') return <Story />;
  return (
    <StoreProvider>
      <Shell route={route as Route}>
        {route === 'village' ? <Village /> : null}
        {route === 'council' ? <Council /> : null}
        {route === 'ledger' ? <Ledger /> : null}
        {route === 'rights' ? <Rights /> : null}
        {route === 'amendments' ? <Amendments /> : null}
        {route === 'about' ? <About /> : null}
      </Shell>
    </StoreProvider>
  );
}
