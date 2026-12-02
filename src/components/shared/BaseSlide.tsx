import { twMerge } from "tailwind-merge";

export interface BaseSlideProps {
  className?: string;
  index: number;
  active: boolean;
}

export function BaseSlide(
  props: BaseSlideProps & {
    children: React.ReactNode;
    attributes?: Record<string, string>;
  },
) {
  return (
    <section
      {...props.attributes}
      aria-hidden={!props.active}
      inert={!props.active}
      className={twMerge(
        "delft-slide mb-8 override-scrollbars transition-opacity overflow-y-auto",
        props.active ? "z-10 opacity-100" : "opacity-0",
        props.className,
      )}
    >
      {props.children}
    </section>
  );
}
