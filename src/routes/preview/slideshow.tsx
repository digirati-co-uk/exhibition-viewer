import { getPreviewHost, PreviewFieldProvider, usePreviewOrigin } from "@/components/PreviewFields";
import "@/components/preview-editing.css";
import { createFileRoute } from "@tanstack/react-router";
import { DelftPresentation } from "../../library";
import { fetchManifest } from "@/helpers/fetch-manifest";
import { getThemeClassName, normalizeThemePreset, type ExhibitionThemeConfig, type FloatingPosition } from "@/theme/exhibition-theme";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MANIFEST_EDITOR_PREVIEW_CONNECT,
  MANIFEST_EDITOR_PREVIEW_READY,
  MANIFEST_EDITOR_PREVIEW_SELECTION,
  ManifestEditorMessagePortVault,
  type PreviewConnectionMessage,
  type PreviewSelectionMessage,
} from "@/helpers/manifest-editor-preview";
import { type PreviewSearchInput, floatingPosition, optionalBoolean, searchParam } from "./-search";


// The viewer rebuilds its tour when this array changes, so it must be the same one on every render.
const NO_OBJECT_LINKS: never[] = [];

export const Route = createFileRoute("/preview/slideshow")({
  component: RouteComponent,
  validateSearch: (search: PreviewSearchInput) => {
    const theme = search.theme || search.preset || search.themePreset;
    return {
      minimal: optionalBoolean(search.minimal),
      floating: optionalBoolean(searchParam(search, "floating", "isFloating")),
      floatingPosition: floatingPosition(searchParam(search, "floating-position", "floatingPosition")),
      labelOnlyFloating: optionalBoolean(searchParam(search, "label-only-floating", "labelOnlyFloating")),
      cutCorners: optionalBoolean(searchParam(search, "cut-corners", "cutCorners")),
      canvas: search.canvas as string | undefined,
      manifestEditorPreview: optionalBoolean(searchParam(search, "manifest-editor-preview", "manifestEditorPreview")) ?? false,
      manifestEditorPreviewOrigin: searchParam(search, "manifest-editor-preview-origin", "manifestEditorPreviewOrigin") as string | undefined,
      ignoreCanvasBackgrounds: optionalBoolean(searchParam(search, "ignore-canvas-backgrounds", "ignoreCanvasBackgrounds")),
      themePreset: theme ? normalizeThemePreset(theme) : undefined,
      manifest: search.manifest || "https://heritage.tudelft.nl/iiif/manifests/irrigation-knowledge/manifest.json",
    };
  },

  loaderDeps: (opts) => {
    return {
      manifest: opts.search.manifest as string,
      manifestEditorPreview: opts.search.manifestEditorPreview as boolean,
    };
  },

  staleTime: 0,

  loader: async ({ deps }) => {
    if (deps.manifestEditorPreview) {
      return null;
    }
    return fetchManifest(
      // "https://heritage.tudelft.nl/iiif/manifests/irrigation-knowledge/manifest.json",
      deps.manifest,
    );
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  const manifest = Route.useLoaderData();
  const themePreset = search.themePreset || (search.minimal ? "minimal" : "delft");

  if (search.manifestEditorPreview) {
    return (
      <ManifestEditorSlideshowPreview
        minimal={!!search.minimal}
        cutCorners={search.cutCorners}
        floating={search.floating as any}
        floatingPosition={search.floatingPosition as any}
        labelOnlyFloating={search.labelOnlyFloating as any}
        origin={search.manifestEditorPreviewOrigin}
        ignoreCanvasBackgrounds={search.ignoreCanvasBackgrounds}
        themePreset={search.themePreset}
      />
    );
  }

  if (!search.manifest || !manifest) {
    return <div>No manifest</div>;
  }

  return (
    <>
      <div
        className={`relative flex h-screen min-h-0 w-full flex-col items-center ${getThemeClassName(themePreset)}`}
        data-cut-corners-enabled="false"
      >
        <DelftPresentation
          manifest={manifest}
          canvasId={search.canvas}
          language="en"
          theme={{ preset: themePreset } satisfies Partial<ExhibitionThemeConfig>}
          viewObjectLinks={NO_OBJECT_LINKS}
          options={{
            cutCorners: search.cutCorners,
            isFloating: search.floating as any,
            floatingPosition: search.floatingPosition as any,
            labelOnlyFloating: search.labelOnlyFloating as any,
            ignoreCanvasBackgrounds: search.ignoreCanvasBackgrounds,
          }}
        />
      </div>
    </>
  );
}

export function ManifestEditorSlideshowPreview(props: Parameters<typeof ConnectedSlideshowPreview>[0]) {
  return (
    <PreviewFieldProvider origin={props.origin}>
      <ConnectedSlideshowPreview {...props} />
    </PreviewFieldProvider>
  );
}

function ConnectedSlideshowPreview({
  minimal,
  cutCorners,
  floating,
  floatingPosition,
  labelOnlyFloating,
  origin,
  ignoreCanvasBackgrounds,
  themePreset,
}: {
  minimal: boolean;
  cutCorners?: boolean;
  floating?: boolean;
  floatingPosition?: FloatingPosition;
  labelOnlyFloating?: boolean;
  origin?: string;
  ignoreCanvasBackgrounds?: boolean;
  themePreset?: ExhibitionThemeConfig["preset"];
}) {
  const resolvedThemePreset = themePreset || (minimal ? "minimal" : "delft");
  const [connection, setConnection] = useState<{
    vault: ManifestEditorMessagePortVault;
    resource: { id: string; type: string };
    canvasId: string | null;
    annotationId: string | null;
  } | null>(null);
  const vaultRef = useRef<ManifestEditorMessagePortVault | null>(null);
  const allowedOrigin = usePreviewOrigin(origin);

  useEffect(() => {
    const target = getPreviewHost();
    function handleWindowMessage(event: MessageEvent) {
      if (event.origin !== allowedOrigin || event.source !== target) return;
      const data = event.data as PreviewConnectionMessage | any;
      if (!data || typeof data !== "object") return;

      if (data._type === MANIFEST_EDITOR_PREVIEW_CONNECT) {
        const port = event.ports[0];
        if (!port) return;
        const vault = new ManifestEditorMessagePortVault(port);
        vaultRef.current?.destroy();
        vaultRef.current = vault;
        void vault.waitUntilReady().then(() => {
          setConnection({
            vault,
            resource: data.resource,
            canvasId: data.canvasId || null,
            annotationId: data.annotationId || null,
          });
        });
      }

      if (data._type === MANIFEST_EDITOR_PREVIEW_SELECTION) {
        const selection = data as PreviewSelectionMessage;
        setConnection((current) =>
          current
            ? {
                ...current,
                resource: selection.resource || current.resource,
                canvasId: selection.canvasId || null,
                annotationId: selection.annotationId || null,
              }
            : current,
        );
      }
    }

    window.addEventListener("message", handleWindowMessage);
    target?.postMessage({ _type: MANIFEST_EDITOR_PREVIEW_READY }, allowedOrigin);

    return () => {
      window.removeEventListener("message", handleWindowMessage);
      vaultRef.current?.destroy();
      vaultRef.current = null;
    };
  }, [allowedOrigin]);

  if (!connection) {
    return (
      <main className="flex h-screen items-center justify-center bg-zinc-950 text-sm text-white/65">
        Waiting for manifest editor preview connection...
      </main>
    );
  }

  if (connection.resource.type !== "Manifest") {
    return (
      <main className="flex h-screen items-center justify-center bg-zinc-950 text-sm text-white/65">
        Slideshow preview supports manifests.
      </main>
    );
  }

  return (
    <div
      className={`flex h-screen min-h-0 w-full flex-col overflow-hidden ${getThemeClassName(resolvedThemePreset)}`}
      data-cut-corners-enabled="false"
    >
      <DelftPresentation
        key={connection.resource.id}
        manifest={connection.resource.id}
        canvasId={connection.canvasId || undefined}
        annotationId={connection.annotationId || undefined}
        customVault={connection.vault as any}
        skipLoadManifest
        language="en"
        theme={{ preset: resolvedThemePreset } satisfies Partial<ExhibitionThemeConfig>}
        viewObjectLinks={NO_OBJECT_LINKS}
        options={{
          cutCorners,
          isFloating: floating as any,
          floatingPosition: floatingPosition as any,
          labelOnlyFloating: labelOnlyFloating as any,
          ignoreCanvasBackgrounds,
        }}
      />
    </div>
  );
}
