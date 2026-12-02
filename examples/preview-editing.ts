import { Vault } from "@iiif/helpers/vault";
import {
  MANIFEST_EDITOR_PREVIEW_ACTIVE_FIELD,
  MANIFEST_EDITOR_PREVIEW_CANVAS_OPTION,
  MANIFEST_EDITOR_PREVIEW_CANVAS_OPTIONS,
  MANIFEST_EDITOR_PREVIEW_CONNECT,
  MANIFEST_EDITOR_PREVIEW_EDIT_MODE,
  MANIFEST_EDITOR_PREVIEW_FIELD,
  MANIFEST_EDITOR_PREVIEW_READY,
  type PreviewCanvasOptions,
  type PreviewField,
} from "../src/helpers/manifest-editor-preview";

const iframe = document.querySelector<HTMLIFrameElement>("#preview")!;
const toggle = document.querySelector<HTMLInputElement>("#edit-mode")!;
const outlines = document.querySelector<HTMLInputElement>("#show-all")!;
const form = document.querySelector<HTMLFormElement>("#field-form")!;
const label = document.querySelector<HTMLLabelElement>("#field-label")!;
const input = document.querySelector<HTMLTextAreaElement>("#field-value")!;
const save = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
const status = document.querySelector<HTMLOutputElement>("#status")!;
const layout = new URLSearchParams(location.search).get("layout");
const route = layout === "slideshow" || layout === "exhibition" ? layout : "scroll";
const previewUrl = new URL(`/preview/${route}`, location.origin);
previewUrl.searchParams.set("manifest-editor-preview", "true");
previewUrl.searchParams.set("manifest-editor-preview-origin", location.origin);

async function start() {
  // Reuse a few local QA slides to demonstrate painting text, image captions and a tour.
  const response = await fetch("/scroll-qa/kitchen-sink.json");
  if (!response.ok) throw new Error("Could not load the example manifest.");
  const fixture = JSON.parse((await response.text()).replaceAll("http://localhost:5174", location.origin));
  const manifest = {
    ...fixture,
    label: { en: ["A closer look"] },
    summary: { en: ["An example exhibition with an image caption, a text panel and a tour."] },
    items: ["floating", "info", "linear", "choice", "audio", "video"].map((name) => {
      const canvas = fixture.items.find(({ id }: { id: string }) => id.endsWith(`/${name}`));
      if (name !== "floating" || canvas.metadata?.length) return canvas;
      return { ...canvas, metadata: [{ label: { en: ["Date"] }, value: { en: ["1900"] } }] };
    }),
    metadata: [{ label: { en: ["Collection"] }, value: { en: ["Example collection"] } }],
    structures: [],
  };
  const vault = new Vault();
  vault.loadManifestSync(manifest.id, manifest);

  let port: MessagePort | undefined;
  let lastActionId = "@genesis";
  let selected: PreviewField | undefined;
  let editLanguageArray = false;

  // Mirror host actions over the port. Manifest Editor already provides this bridge.
  const dispatch = vault.dispatch.bind(vault);
  vault.dispatch = (action) => {
    const result = dispatch(action);
    const id = crypto.randomUUID();
    port?.postMessage(JSON.stringify({ _type: "vault-action", _id: id, _lastActionId: lastActionId, action }));
    lastActionId = id;
    return result;
  };

  function sendEditMode() {
    iframe.contentWindow?.postMessage(
      { _type: MANIFEST_EDITOR_PREVIEW_EDIT_MODE, enabled: toggle.checked, outlines: outlines.checked, accent: "#b84c74" },
      previewUrl.origin,
    );
  }

  const placements = ["image", "top", "bottom", "left", "right"];

  /** A host offers only the settings that would change something on screen. This one offers text placement. */
  function sendCanvasOptions() {
    const canvases: PreviewCanvasOptions = {};
    for (const reference of vault.get<any>({ id: manifest.id, type: "Manifest" }).items) {
      const behavior: string[] = vault.get<any>(reference).behavior || [];
      if (behavior.includes("info")) continue;
      canvases[reference.id] = [{
        id: "placement",
        label: "Text placement",
        options: placements.map((value) => ({ id: value, label: value === "image" ? "Image only" : `Text ${value}`, selected: behavior.includes(value) })),
      }];
    }
    iframe.contentWindow?.postMessage({ _type: MANIFEST_EDITOR_PREVIEW_CANVAS_OPTIONS, canvases }, previewUrl.origin);
  }

  /** Keeps the field being edited highlighted in the preview. */
  function sendActiveField(field: PreviewField | null) {
    iframe.contentWindow?.postMessage({ _type: MANIFEST_EDITOR_PREVIEW_ACTIVE_FIELD, field }, previewUrl.origin);
  }

  function resolveField(field: PreviewField) {
    // The demo edits only these fields. Resolve the entity from the current host Vault.
    const source = field.resource;
    if (!source?.id || !["Manifest", "Canvas", "Range", "Annotation", "TextualBody", "Image", "Dataset"].includes(source.type)) return;
    const metadata = /^\/metadata\/(0|[1-9]\d*)\/(label|value)$/.exec(field.path);
    const text = /^(?:\/(?:label|summary|rights|value)|\/requiredStatement\/(?:label|value))$/.test(field.path) || !!metadata;
    if (!text && !/^\/(?:body|target|thumbnail|accompanyingCanvas|placeholderCanvas|metadata|id|provider|homepage|seeAlso|rendering|items|structures|behavior)(?:\/(?:0|[1-9]\d*))?$/.test(field.path)) return;
    const type = vault.getState().iiif.mapping[source.id];
    if (type !== "Manifest" && type !== "Canvas" && type !== "Range" && type !== "Annotation" && type !== "ContentResource") return;
    const ref = { id: source.id, type } as const;
    const entity = vault.get(ref) as Record<string, any> | null;
    if (entity?.type !== source.type) return;
    const [, key, child] = field.path.split("/");
    const row = metadata ? Number(metadata[1]) : undefined;
    const property = metadata ? metadata[2] : child;
    const container = row === undefined ? entity[key] : entity[key]?.[row];
    if (row !== undefined && !container) return;
    const value = property ? container?.[property] : container;
    const editable = text && (field.path !== "/value" || source.type === "TextualBody");
    return { ref, entity, key, property, row, container, value, editable, addMetadata: field.path === "/metadata" };
  }

  window.addEventListener("message", (event) => {
    if (event.source !== iframe.contentWindow || event.origin !== previewUrl.origin) return;
    if (event.data?._type === MANIFEST_EDITOR_PREVIEW_READY) {
      port?.close();
      const channel = new MessageChannel();
      port = channel.port1;
      const hostPort = port;
      lastActionId = "@genesis";
      hostPort.onmessage = ({ data }) => {
        if (JSON.parse(data)._type === "init-request") {
          hostPort.postMessage(JSON.stringify({ _type: "init-response", data: vault.getState() }));
          toggle.disabled = false;
          outlines.disabled = false;
          status.textContent = "Preview connected.";
        }
      };
      iframe.contentWindow?.postMessage(
        { _type: MANIFEST_EDITOR_PREVIEW_CONNECT, resource: { id: manifest.id, type: "Manifest" } },
        previewUrl.origin,
        [channel.port2],
      );
      sendEditMode();
      sendCanvasOptions();
      if (selected) sendActiveField(selected);
    }

    if (event.data?._type === MANIFEST_EDITOR_PREVIEW_CANVAS_OPTION && placements.includes(event.data.optionId)) {
      const ref = { id: String(event.data.canvasId), type: "Canvas" as const };
      const behavior: string[] = (vault.get<any>(ref)?.behavior || []).filter((item: string) => !placements.includes(item));
      vault.modifyEntityField(ref, "behavior", [...behavior, event.data.optionId]);
      sendCanvasOptions();
    }

    if (event.data?._type === MANIFEST_EDITOR_PREVIEW_FIELD && toggle.checked) {
      const field = event.data.field as PreviewField;
      const resolved = field && resolveField(field);
      if (!resolved) {
        sendActiveField(null);
        return;
      }
      selected = field;
      sendActiveField(field);
      const language = field.language || "en";
      label.textContent = `${field.resource.type} ${field.path}`;
      const values = resolved.value?.[language];
      editLanguageArray = resolved.editable && Array.isArray(values) && values.length > 1;
      save.hidden = input.readOnly = !(resolved.editable || resolved.addMetadata);
      save.textContent = resolved.addMetadata ? "Add metadata row" : "Save to preview";
      if (resolved.addMetadata) {
        input.value = "";
        label.textContent = "New metadata label";
      } else if (resolved.editable) {
        input.value = typeof resolved.value === "string" ? resolved.value : editLanguageArray ? JSON.stringify(values, null, 2) : values?.[0] || "";
        if (editLanguageArray) label.textContent += " (JSON list of values)";
      } else {
        input.value = JSON.stringify(field.renderedResource ? { selected: field.renderedResource, value: resolved.value } : resolved.value, null, 2) || "";
      }
      form.hidden = false;
      status.textContent = input.readOnly ? "Field address received. A provider can open its specialised editor here." : "Field selected.";
      input.focus();
    }
  });

  toggle.addEventListener("change", () => {
    sendEditMode();
    form.hidden = true;
    selected = undefined;
    sendActiveField(null);
  });
  outlines.addEventListener("change", sendEditMode);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selected) return;
    const resolved = resolveField(selected);
    if (!resolved) return;
    const { ref, entity, key, property, row, container, value } = resolved;
    const language = selected.language || "en";
    if (resolved.addMetadata) {
      if (!input.value.trim()) return;
      vault.modifyEntityField(ref, "metadata", [...(entity.metadata || []), { label: { [language]: [input.value] }, value: {} }]);
    } else if (resolved.editable) {
      let values = [input.value];
      if (editLanguageArray) {
        try {
          const parsed: unknown = JSON.parse(input.value);
          if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === "string")) throw new Error();
          values = parsed;
        } catch {
          status.textContent = "Enter a JSON list of text values.";
          return;
        }
      }
      const next = typeof value === "string" || selected.path === "/rights" || selected.path === "/value"
        ? input.value
        : { ...value, [language]: values };
      if (row === undefined) {
        vault.modifyEntityField(ref, key, property ? { ...container, [property]: next } : next);
      } else {
        const rows = [...entity.metadata];
        rows[row] = { ...container, [property]: next };
        vault.modifyEntityField(ref, "metadata", rows);
      }
    }
    status.textContent = "Saved to the preview for this session.";
  });

  iframe.src = previewUrl.href;
}

void start().catch(() => {
  status.textContent = "Could not load the editing demo.";
});
