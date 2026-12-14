import type { ExhibitionStep } from "@/helpers/exhibition-store";
import type { ObjectLink } from "@/helpers/object-links";
import { Fragment } from "react";

export function ObjectLinks({
  step,
  links = step?.objectLinks ?? (step?.objectLink ? [step.objectLink] : []),
  className,
}: {
  step?: Pick<ExhibitionStep, "objectLink" | "objectLinks"> | null;
  links?: ObjectLink[];
  className?: string;
}) {
  const destinations = new Map<string, ObjectLink>();

  for (const link of links) {
    const key = JSON.stringify([link.slug, link.targetCanvasId]);
    if (link.component && !destinations.has(key)) destinations.set(key, link);
  }

  if (!destinations.size) return null;
  const children = Array.from(destinations, ([key, link]) => <Fragment key={key}>{link.component}</Fragment>);
  return className ? <div className={className}>{children}</div> : <>{children}</>;
}
