import { getLandingViewer } from "@/lib/viewer";
import { ViewerProvider } from "@/components/landing/ViewerProvider";
import { HomeClient } from "@/components/landing/HomeClient";

export default function HomePage() {
  const viewerPromise = getLandingViewer();

  return (
    <ViewerProvider viewerPromise={viewerPromise}>
      <HomeClient />
    </ViewerProvider>
  );
}
