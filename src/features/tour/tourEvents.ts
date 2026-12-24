export const TOUR_REPLAY_EVENT = 'ojt-flow-replay-tour';

export function triggerAppTourReplay(): void {
  window.dispatchEvent(new CustomEvent(TOUR_REPLAY_EVENT));
}
