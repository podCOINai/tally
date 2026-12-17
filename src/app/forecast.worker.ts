/// <reference lib="webworker" />
// Runs advisors' forecasts off the main thread, so the village keeps responding.
import { forecast, type Action, type World } from '../engine';

interface Request {
  id: number;
  world: World;
  actions: { id: string; action: Action }[];
}

self.onmessage = (e: MessageEvent<Request>) => {
  const { id, world, actions } = e.data;
  for (const a of actions) {
    const result = forecast(world, a.action, { futures: 12, years: 5 });
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, proposalId: a.id, forecast: result });
  }
};
