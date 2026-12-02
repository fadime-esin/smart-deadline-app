/**
 * A tiny "something changed" signal. Screens that show derived data (the
 * work plan, priorities) listen to it, so a change saved on another screen,
 * such as new working hours, shows up at once, even if that screen is
 * already open in the background.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

/** Tells every listener that saved data has changed. */
export function notifyDataChanged(): void {
  for (const listener of listeners) listener();
}

/** Calls `listener` after every change; returns a function that stops listening. */
export function onDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
