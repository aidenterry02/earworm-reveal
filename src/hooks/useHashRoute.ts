import { useSyncExternalStore } from 'react';

export type Route = 'decoy' | 'control' | 'settings';

const PATHS: Record<Route, string> = { decoy: '#/', control: '#/control', settings: '#/control/settings' };
const PARENTS: Record<Route, Route> = { decoy: 'decoy', control: 'decoy', settings: 'control' };

function parse(): Route {
  const match = (Object.keys(PATHS) as Route[]).find((route) => PATHS[route] === window.location.hash);
  return match ?? 'decoy';
}

/** How many screens deep the visitor is, so closing never walks out of the app. */
function depth(): number {
  return (history.state as { depth?: number } | null)?.depth ?? 0;
}

let current = parse();
let returningToDecoy = false;
const listeners = new Set<() => void>();

function set(route: Route): void {
  current = route;
  listeners.forEach((listener) => listener());
}

function replace(route: Route): void {
  history.replaceState({ depth: 0 }, '', PATHS[route]);
  set(route);
}

function onHistoryChange(): void {
  if (returningToDecoy) {
    returningToDecoy = false;
    if (parse() !== 'decoy') return replace('decoy');
  }
  set(parse());
}
window.addEventListener('popstate', onHistoryChange);

export function openRoute(route: Route): void {
  if (route === current) return;
  history.pushState({ depth: depth() + 1 }, '', PATHS[route]);
  set(route);
}

export function goBack(): void {
  if (depth() > 0) history.back();
  else replace(PARENTS[current]);
}

/** Shows the decoy at once, then unwinds history behind it so Back can't reopen the panel. */
export function returnToDecoy(): void {
  const steps = depth();
  if (steps === 0) return replace('decoy');
  returningToDecoy = true;
  set('decoy');
  history.go(-steps);
}

export function useHashRoute(): Route {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
