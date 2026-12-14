import { getPreviewHost, PreviewFieldProvider, usePreviewOrigin } from "@/components/PreviewFields";
import "@/components/preview-editing.css";
import { createFileRoute } from "@tanstack/react-router";
import { DelftExhibition } from "../../library";
import { fetchManifest } from "@/helpers/fetch-manifest";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import type { DelftExhibitionProps } from "@/DelftExhibition";
import {
  MANIFEST_EDITOR_PREVIEW_CONNECT,
  MANIFEST_EDITOR_PREVIEW_READY,
  MANIFEST_EDITOR_PREVIEW_SELECTION,
  ManifestEditorMessagePortVault,
  type PreviewConnectionMessage,
} from "@/helpers/manifest-editor-preview";
import { getThemeClassName, normalizeThemePreset, type ExhibitionThemeConfig } from "@/theme/exhibition-theme";
import { type PreviewSearchInput, exhibitionTableOfContentsPlacement, optionalBoolean } from "./-search";

// The viewer rebuilds its tour when this array changes, so it must be the same one on every render.
const NO_OBJECT_LINKS: never[] = [];

export const Route = createFileRoute("/preview/exhibition")({
  component: RouteComponent,
  validateSearch: (search: PreviewSearchInput) => {
    return {
      manifestEditorPreview:
        search["manifest-editor-preview"] === "true" ||
        search["manifest-editor-preview"] === true,
      manifestEditorPreviewOrigin: search[
        "manifest-editor-preview-origin"
      ] as string | undefined,
      manifest:
        search.manifest ||
        "https://heritage.tudelft.nl/iiif/manifests/irrigation-knowledge/manifest.json",
      cutCorners: optionalBoolean(search["cut-corners"]),
      fullTitleBar: optionalBoolean(search["full-title-bar"]),
      showProgressBar: optionalBoolean(search["show-progress-bar"]),
      tableOfContentsPlacement: exhibitionTableOfContentsPlacement(search["toc-placement"]),
      ignoreCanvasBackgrounds: search["ignore-canvas-backgrounds"] === "true" || search["ignore-canvas-backgrounds"] === true,
      themePreset: normalizeThemePreset(search.theme || search.preset),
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
    return fetchManifest(deps.manifest);
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  const manifest = Route.useLoaderData();

  if (search.manifestEditorPreview) {
    return (
      <ManifestEditorExhibitionPreview
        origin={search.manifestEditorPreviewOrigin}
        cutCorners={search.cutCorners}
        fullTitleBar={search.fullTitleBar}
        showProgressBar={search.showProgressBar}
        tableOfContentsPlacement={search.tableOfContentsPlacement}
        ignoreCanvasBackgrounds={search.ignoreCanvasBackgrounds}
        themePreset={search.themePreset}
      />
    );
  }

  if (!search.manifest) {
    return <div>No manifest</div>;
  }

  return (
    <>
      <div
        className={`flex w-full flex-col items-center ${getThemeClassName(search.themePreset)}`}
        data-cut-corners-enabled="false"
      >
        <div className="min-h-[90vh] w-full max-w-screen-xl px-5 py-10 lg:px-10">
          <div className="flex h-full w-full flex-col items-center">
            <DelftExhibition
              manifest={manifest as any}
              language="en"
              viewObjectLinks={NO_OBJECT_LINKS}
              options={{
                cutCorners: search.cutCorners,
                fullTitleBar: search.fullTitleBar,
                showProgressBar: search.showProgressBar,
                tableOfContentsPlacement: search.tableOfContentsPlacement,
                ignoreCanvasBackgrounds: search.ignoreCanvasBackgrounds,
              }}
              theme={{ preset: search.themePreset } satisfies Partial<ExhibitionThemeConfig>}
            />
          </div>
        </div>
      </div>
    </>
  );
}

export function ManifestEditorExhibitionPreview(props: Parameters<typeof ConnectedExhibitionPreview>[0]) {
  return (
    <PreviewFieldProvider origin={props.origin}>
      <ConnectedExhibitionPreview {...props} />
    </PreviewFieldProvider>
  );
}

function ConnectedExhibitionPreview({
  origin,
  cutCorners,
  fullTitleBar,
  showProgressBar,
  tableOfContentsPlacement,
  ignoreCanvasBackgrounds,
  themePreset,
  disablePresentation,
  viewerOptions,
  ExhibitionComponent = DelftExhibition,
}: {
  origin?: string;
  cutCorners?: boolean;
  fullTitleBar?: boolean;
  showProgressBar?: boolean;
  tableOfContentsPlacement?: "header" | "footer";
  ignoreCanvasBackgrounds?: boolean;
  themePreset: ExhibitionThemeConfig["preset"];
  disablePresentation?: boolean;
  viewerOptions?: DelftExhibitionProps["options"];
  ExhibitionComponent?: ComponentType<DelftExhibitionProps>;
}) {
  const [connection, setConnection] = useState<{
    vault: ManifestEditorMessagePortVault;
    resource: { id: string; type: string };
    canvasId: string | null;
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
          });
        });
      }

      if (data._type === MANIFEST_EDITOR_PREVIEW_SELECTION) {
        setConnection((current) =>
          current
            ? {
                ...current,
                resource: data.resource || current.resource,
                canvasId: data.canvasId || null,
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

  return (
    <div
      className={`flex w-full flex-col items-center ${getThemeClassName(themePreset)}`}
      data-cut-corners-enabled="false"
    >
      <div className="min-h-[90vh] w-full max-w-screen-xl px-5 py-10 lg:px-10">
        <div className="flex h-full w-full flex-col items-center">
          <ExhibitionComponent
            key={connection.resource.id}
            manifest={connection.resource.id}
            canvasId={connection.canvasId || undefined}
            customVault={connection.vault as any}
            skipLoadManifest
            language="en"
            viewObjectLinks={NO_OBJECT_LINKS}
            options={{ ...viewerOptions, cutCorners, fullTitleBar, showProgressBar, tableOfContentsPlacement, ignoreCanvasBackgrounds, disablePresentation }}
            theme={{ preset: themePreset } satisfies Partial<ExhibitionThemeConfig>}
          />
        </div>
      </div>
    </div>
  );
}
