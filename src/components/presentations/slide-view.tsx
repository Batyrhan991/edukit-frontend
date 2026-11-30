import { CREDIT_FONT, CREDIT_HEIGHT, imageUrl, lines, SLIDE_H, SLIDE_W, type Slide, type SlideElement } from "@/lib/slides";

const pct = (value: number, total: number) => `${(value / total) * 100}%`;

/**
 * Слайд только для просмотра: элементы в процентах от холста 960×540, размер шрифта — в единицах ширины контейнера (cqw),
 * поэтому миниатюра и большой слайд выглядят одинаково. Текст AI выводится только как текст.
 */
/** imageSrc — адрес картинки по её id (в общей библиотеке — через материал, а не напрямую). */
export function SlideView({ slide, label, className = "", imageSrc = imageUrl }: { slide: Slide; label?: string; className?: string; imageSrc?: (imageId: string) => string }) {
  return (
    <div
      className={`relative aspect-video w-full overflow-hidden border border-border [container-type:inline-size] ${className}`}
      style={{ backgroundColor: slide.background ?? "#FFFFFF" }}
      role="img"
      aria-label={label}
      data-testid="slide"
    >
      {slide.elements.map((e) => (
        <Element key={e.id} element={e} imageSrc={imageSrc} />
      ))}
    </div>
  );
}

function Element({ element: e, imageSrc }: { element: SlideElement; imageSrc: (imageId: string) => string }) {
  const box = { left: pct(e.x, SLIDE_W), top: pct(e.y, SLIDE_H), width: pct(e.w, SLIDE_W), height: pct(e.h, SLIDE_H) };
  if (e.type === "image") {
    return (
      <figure className="absolute m-0 overflow-hidden" style={box}>
        {/* Своя картинка с сервера EduKit; вписана целиком, как в PPTX и PDF. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageSrc(e.imageId)} alt={e.credit} className="h-full w-full object-contain" loading="lazy" draggable={false} />
        <figcaption
          className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-[0.6cqw] text-white"
          style={{ height: pct(CREDIT_HEIGHT, e.h), fontSize: `${(CREDIT_FONT / SLIDE_W) * 100}cqw`, lineHeight: `${(CREDIT_HEIGHT / SLIDE_W) * 100}cqw` }}
        >
          {e.credit}
        </figcaption>
      </figure>
    );
  }

  if (e.type === "shape") {
    return (
      <div
        aria-hidden
        className="absolute"
        style={{ ...box, backgroundColor: e.fill ?? "transparent", border: e.stroke ? `2px solid ${e.stroke}` : undefined, borderRadius: e.shape === "ellipse" ? "50%" : 0 }}
      />
    );
  }

  const style = {
    ...box,
    color: e.color ?? "#0F172A",
    fontSize: `${((e.fontSize ?? 20) / SLIDE_W) * 100}cqw`,
    fontWeight: e.bold ? 700 : 400,
    fontStyle: e.italic ? "italic" : "normal",
    textAlign: e.align ?? "left",
    lineHeight: 1.25,
  } as const;
  if (e.bullets) {
    return (
      <ul className="absolute list-disc space-y-[0.4em] overflow-hidden pl-[1.2em]" style={style}>
        {lines(e.text).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    );
  }

  return (
    <p className="absolute overflow-hidden break-words whitespace-pre-line" style={style}>
      {e.text}
    </p>
  );
}
