// A IIIF rendering can point anywhere. Only embed Sketchfab's model player.
export function sketchfabEmbed(rendering: { id?: string; type?: string; format?: string } | null | undefined) {
  if (rendering?.type !== "Model" || rendering.format !== "text/html") return;
  const match = /^https:\/\/(?:www\.)?sketchfab\.com\/models\/([a-f0-9]{32})\/embed\/?(?:\?.*)?$/i.exec(rendering.id ?? "");
  if (match) return `https://sketchfab.com/models/${match[1]}/embed`;
}
