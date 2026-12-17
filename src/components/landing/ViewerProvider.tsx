"use client";

import { createContext, use, useContext, type ReactNode } from "react";
import { GUEST_VIEWER, type LandingViewerState } from "@/lib/viewer-types";

const ViewerPromiseContext = createContext<Promise<LandingViewerState> | null>(
  null
);

export function ViewerProvider({
  viewerPromise,
  children,
}: {
  viewerPromise: Promise<LandingViewerState>;
  children: ReactNode;
}) {
  return (
    <ViewerPromiseContext.Provider value={viewerPromise}>
      {children}
    </ViewerPromiseContext.Provider>
  );
}

/**
 * Unwraps the streamed viewer promise inside any `<Suspense>` slot.
 */
export function useLandingViewer(): LandingViewerState {
  const promise = useContext(ViewerPromiseContext);
  if (!promise) return GUEST_VIEWER;
  return use(promise);
}
