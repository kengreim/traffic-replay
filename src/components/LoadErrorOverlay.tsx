import { useStore } from "../store";

const buttonClass =
  "cursor-pointer rounded px-4 py-2 text-sm font-medium text-white transition-colors";

/** Sits below the event drawer, so another event can still be picked. */
export function LoadErrorOverlay() {
  const loadError = useStore((s) => s.loadError);
  const hasEvents = useStore((s) => s.eventsMetadata.length > 0);
  const retryLoad = useStore((s) => s.retryLoad);
  const setEventDrawerOpen = useStore((s) => s.setEventDrawerOpen);

  if (!loadError) return null;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50">
      <div role="alert" className="rounded-lg bg-slate-800 px-6 py-4 text-white shadow-lg">
        <p>{loadError.message}</p>
        <div className="mt-4 flex justify-center space-x-3">
          {loadError.canRetry && (
            <button
              type="button"
              className={`${buttonClass} bg-sky-600 hover:bg-sky-500`}
              onClick={retryLoad}
            >
              Retry
            </button>
          )}
          {hasEvents && (
            <button
              type="button"
              className={`${buttonClass} bg-slate-600 hover:bg-slate-500`}
              onClick={() => setEventDrawerOpen(true)}
            >
              Select another event
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
