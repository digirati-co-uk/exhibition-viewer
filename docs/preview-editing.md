# Editing from an Exhibition Viewer preview

Run `pnpm start` and open [the editing demo](http://localhost:5174/preview-editing.html). Hover the preview, then click something to edit it in the host form and save to see it update in the iframe. The demo keeps changes in memory for the current session. Add `?layout=slideshow` or `?layout=exhibition` to see the other layouts.

Published exhibitions are unaffected. Editing only exists on the preview routes, and only once a host turns it on.

## What the viewer does while editing

The page looks as it does to visitors until something is hovered. Every control is drawn in an overlay above the viewer, so nothing in the exhibition moves and nothing can clip the controls.

- **Hovering** an editable thing outlines it and shows a toolbar at its top right with a pencil. Images are outlined where they are visible, even when the picture runs past its block.
- **Text** can also be clicked directly. Selecting text to copy it does not count as a click.
- **Links and buttons keep working.** Contents entries, links, tour stop cards and tour lists are edited from the toolbar.
- **Images, regions and media** have their own toolbars. A tour step that frames a whole image is combined with that image. Panning, zooming, popups and tour markers behave as usual.
- **Blank fields** show an **+ Add** button where they would appear, without hovering.
- **Display options** offered by the host appear as a **Layout** button in the top right of the slide under the pointer.
- **Information popups** list a slide's title, summary, metadata, rights, credit and related resources while editing, so anything not visible on the page can still be edited or added.
- The **active field** stays highlighted wherever it appears.

With `outlines` on, everything editable is outlined at once, every slide has an information button and an **Exhibition details** button covers the manifest.

## Connect a host such as Manifest Editor

1. Open a viewer preview route with `manifest-editor-preview=true` and set `manifest-editor-preview-origin` to the host's origin. For example, a host at `https://editor.example.org` would open `/preview/scroll?manifest-editor-preview=true&manifest-editor-preview-origin=https%3A%2F%2Feditor.example.org` on the viewer's origin. Scroll, slideshow, and full-page routes use the same messages.
2. Listen for `manifest-editor:iframe-preview:ready` and use the existing `manifest-editor:iframe-preview:connect` handshake with a `MessageChannel`. Manifest Editor's exhibition preview panel already does this and attaches its Vault bridge. The [demo host source](../examples/preview-editing.ts) shows a small working bridge for other hosts.
3. Send the current editing preference after connecting and whenever the user changes it. Editing starts off. Resend it when the iframe reloads and announces that it is ready again.

```js
iframe.contentWindow.postMessage(
  {
    _type: "manifest-editor:iframe-preview:edit-mode",
    enabled: true,
    outlines: false, // optional: outline everything that can be edited
    accent: "#b84c74", // optional: any CSS colour, so the controls match the host
  },
  viewerOrigin,
);
```

Only handle messages from the preview iframe's window and configured origin. The viewer checks the host window and origin as well. Use the actual target origin when sending messages.

## Handle a field selection

Selecting something sends a window message like this.

```js
{
  _type: "manifest-editor:iframe-preview:field",
  field: {
    resource: { id: "https://example.org/canvas/12", type: "Canvas" },
    path: "/summary",
    language: "en"
  }
}
```

- `resource` identifies the IIIF entity that owns the value. A text block may point to a `TextualBody` whose normalized Vault reference is stored under `ContentResource`. Use the Vault's mapping to resolve the reference. Anonymous body IDs such as `vault://…` come from the shared Vault snapshot and are only valid for that preview session.
- `path` is a JSON Pointer relative to the resource. Examples include `/label`, `/summary`, `/requiredStatement/value`, and `/value` on a `TextualBody`. A blank field may name a property that does not exist yet.
- `language` is optional. For language maps it identifies the displayed language when resolved, including `none` for untagged values. The address selects the entire language entry, which may contain multiple values. A text body's `value` is a string even when the body has a language.
- `canvasId` and `annotationId` are optional context. Use them to locate the slide or tour step in the editor. The resource and path determine which field to edit.

Resolve the resource against the host's current manifest, check that the host supports editing that path, and open the appropriate editor. Save through the host Vault as usual. The existing bridge mirrors the update into the iframe. If a tour caption shows a heading and description extracted from one HTML body, either fragment opens that same rich-text field.

## Show which field is being edited

The viewer highlights a field as soon as it is selected. Send the field back to keep the highlight in step with the editor, and `null` when the user moves on or the host has no editor for it.

```js
iframe.contentWindow.postMessage(
  { _type: "manifest-editor:iframe-preview:active-field", field },
  viewerOrigin,
);
```

The highlight matches on `resource.id` and `path`, plus `renderedResource.id` when both sides have one. Resend it after a reload. Turning editing off clears it.

## Offer display options

A host can offer settings for individual slides, such as where the text sits. Send the whole list, keyed by canvas id, after connecting and whenever it changes. Offer only settings that would change something in the current layout.

```js
iframe.contentWindow.postMessage(
  {
    _type: "manifest-editor:iframe-preview:canvas-options",
    canvases: {
      "https://example.org/canvas/12": [
        {
          id: "placement",
          label: "Text placement",
          options: [
            { id: "left", label: "Text left of image", selected: true },
            { id: "right", label: "Text right of image", selected: false },
          ],
        },
      ],
    },
  },
  viewerOrigin,
);
```

Choosing one sends this back. The viewer changes nothing itself: check the choice against what was offered, apply it to the host Vault, and send the new list.

```js
{
  _type: "manifest-editor:iframe-preview:canvas-option",
  canvasId: "https://example.org/canvas/12",
  groupId: "placement",
  optionId: "right"
}
```

## Attributes

While editing, marked elements expose `data-iiif-id`, `data-iiif-type`, `data-iiif-path`, `data-iiif-editable` and `data-iiif-hint`, with optional `data-iiif-language`, `data-iiif-canvas-id`, `data-iiif-annotation-id`, `data-iiif-rendered-id`, `data-iiif-active`, `data-iiif-empty` and `data-iiif-linked`. Further fields an element offers are listed in `data-iiif-actions` and `data-iiif-missing`, and `data-iiif-section` names the canvas a slide shows. An iframe host uses the messages above, so it can work across origins without reading the iframe DOM.

## Images, media and metadata

| Target | Address sent to the host |
| --- | --- |
| Image or visible Choice alternative | The painting Annotation at `/body`. `renderedResource` identifies the displayed Image, even when several images share the painting annotation. |
| Tour region or highlight | The Annotation that owns the region at `/target`. The outline uses the selector's bounds, including for SVG regions. Regions covering a whole image or canvas, or targeting an image itself, are not outlined separately. |
| Audio or video source | The painting Annotation at `/body`. |
| Poster, artwork, waveform | An existing `/thumbnail/0`, `/accompanyingCanvas` or `/placeholderCanvas` reference. A supplied waveform sends the waveform resource at `/value` or `/id`. |
| Metadata | The row's original index, such as `/metadata/2/value`. **Add metadata row** sends `/metadata`. |
| Related resources | `/provider/0`, `/homepage/0`, `/seeAlso/0`, `/rendering/0` or `/thumbnail/0`, and the linked resource's `/label`. |
| Contents entries and navigation titles | The source Canvas, Range or Manifest at `/label`. |

The demo saves text and metadata locally. For a language with multiple values, it edits the complete list as JSON. For image, media, geometry and reference selections it displays the address and payload. A host should route those selections to its own specialised editors. The viewer has no generic editor for arbitrary IIIF properties.
