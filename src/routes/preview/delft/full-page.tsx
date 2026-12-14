import { fetchManifest } from "@/helpers/fetch-manifest";
import { createFileRoute } from "@tanstack/react-router";
import { DelftExhibition, type DelftExhibitionProps } from "@/delft";
import { getThemeClassName, normalizeThemePreset } from "@/theme/exhibition-theme";
import { ManifestEditorExhibitionPreview } from "../exhibition";
import { type PreviewSearchInput, optionalBoolean, searchParam } from "../-search";

const DEFAULT_MANIFEST =
  "https://heritage.tudelft.nl/iiif/manifests/novieten/manifest.json";

export const Route = createFileRoute("/preview/delft/full-page")({
  component: RouteComponent,
  validateSearch: (search: PreviewSearchInput) => ({
    manifestEditorPreview:
      optionalBoolean(
        searchParam(search, "manifest-editor-preview", "manifestEditorPreview"),
      ) ?? false,
    manifestEditorPreviewOrigin: searchParam(
      search,
      "manifest-editor-preview-origin",
      "manifestEditorPreviewOrigin",
    ) as string | undefined,
    manifest: (search.manifest as string) || DEFAULT_MANIFEST,
    themePreset: normalizeThemePreset(search.theme || search.preset || search.themePreset || "delft"),
    showRangeTitles: optionalBoolean(searchParam(search, "show-range-titles", "showRangeTitles")),
    showNavigationControls: optionalBoolean(searchParam(search, "show-navigation-controls", "showNavigationControls")),
    metadataPopup: optionalBoolean(searchParam(search, "metadata-popup", "metadataPopup")),
    showProgressTableOfContents: optionalBoolean(searchParam(search, "show-progress-table-of-contents", "showProgressTableOfContents")),
    canvas: search.canvas as string | undefined,
    cutCorners: optionalBoolean(searchParam(search, "cut-corners", "cutCorners")),
    fullTitleBar: optionalBoolean(
      searchParam(search, "full-title-bar", "fullTitleBar"),
    ),
    showProgressBar: optionalBoolean(
      searchParam(search, "show-progress-bar", "showProgressBar"),
    ),
    tableOfContentsPlacement:
      searchParam(search, "toc-placement", "tableOfContentsPlacement") === "header"
        ? "header" as const
        : searchParam(search, "toc-placement", "tableOfContentsPlacement") ===
            "footer" as const
          ? "footer" as const
          : undefined,
    disablePresentation: optionalBoolean(
      searchParam(
        search,
        "disable-presentation",
        "disablePresentation",
      ),
    ),
    ignoreCanvasBackgrounds: optionalBoolean(
      searchParam(
        search,
        "ignore-canvas-backgrounds",
        "ignoreCanvasBackgrounds",
      ),
    ),
  }),
  loaderDeps: ({ search }) => ({
    manifest: search.manifest,
    manifestEditorPreview: search.manifestEditorPreview,
  }),
  staleTime: 0,
  loader: ({ deps }) =>
    deps.manifestEditorPreview ? null : fetchManifest(deps.manifest),
});

function RouteComponent() {
  const search = Route.useSearch();
  const manifest = Route.useLoaderData() as DelftExhibitionProps['manifest'];

  const delft = search.themePreset === "delft";
  const options = {
    showRangeTitles: search.showRangeTitles ?? (delft ? true : undefined),
    showNavigationControls: search.showNavigationControls ?? (delft ? false : undefined),
    metadataPopup: search.metadataPopup ?? (delft ? false : undefined),
    showProgressTableOfContents: search.showProgressTableOfContents ?? (delft ? false : undefined),
  };

  if (search.manifestEditorPreview) {
    return (
      <ManifestEditorExhibitionPreview
        origin={search.manifestEditorPreviewOrigin}
        cutCorners={search.cutCorners}
        fullTitleBar={search.fullTitleBar ?? true}
        viewerOptions={options}
        showProgressBar={search.showProgressBar ?? (delft ? false : undefined)}
        tableOfContentsPlacement={search.tableOfContentsPlacement}
        ignoreCanvasBackgrounds={search.ignoreCanvasBackgrounds ?? (delft ? true : undefined)}
        disablePresentation={search.disablePresentation}
        themePreset={search.themePreset}
        ExhibitionComponent={DelftExhibition}
      />
    );
  }

  return (
    <div
      className={`flex w-full flex-col items-center ${getThemeClassName(search.themePreset)}`}
      data-cut-corners-enabled="false"
    >
      <div className="min-h-[90vh] w-full max-w-screen-xl px-5 py-10 lg:px-10">
        <div className="flex h-full w-full flex-col items-center">
          <DelftExhibition
            manifest={manifest!}
            canvasId={search.canvas}
            language="en"
            viewObjectLinks={[]}
            options={{
              cutCorners: search.cutCorners,
              ...options,
              fullTitleBar: search.fullTitleBar ?? true,
              showProgressBar: search.showProgressBar ?? (delft ? false : undefined),
              tableOfContentsPlacement: search.tableOfContentsPlacement,
              ignoreCanvasBackgrounds: search.ignoreCanvasBackgrounds ?? (delft ? true : undefined),
              disablePresentation: search.disablePresentation,
            }}
            theme={{ preset: search.themePreset }}
          />
        </div>
      </div>
    </div>
  );
}
