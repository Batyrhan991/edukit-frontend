"use client";

import type Konva from "konva";
import { useEffect, useRef } from "react";
import { Ellipse, Group, Layer, Rect, Stage, Text, Transformer } from "react-konva";
import { clampBox, MIN_SIZE } from "@/lib/slide-editor";
import { lines, SLIDE_H, SLIDE_W, type Slide, type SlideElement } from "@/lib/slides";

export const SLIDE_FONT = "Arial, 'Helvetica Neue', sans-serif";

/**
 * Холст одного слайда (Konva). Координаты — в точках холста 960×540, масштаб — по ширине контейнера.
 * Перетаскивание и изменение размера не выводят элемент за слайд; итог передаётся наверх одним изменением.
 */
export function SlideCanvas({
  slide,
  width,
  selectedId,
  onSelect,
  onChange,
  label,
}: {
  slide: Slide;
  width: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, box: { x: number; y: number; w: number; h: number }) => void;
  label: string;
}) {
  const scale = width / SLIDE_W;
  const transformer = useRef<Konva.Transformer>(null);
  const layer = useRef<Konva.Layer>(null);

  useEffect(() => {
    const node = selectedId ? layer.current?.findOne(`#${CSS.escape(selectedId)}`) : null;
    transformer.current?.nodes(node ? [node] : []);
    transformer.current?.getLayer()?.batchDraw();
  }, [selectedId, slide]);

  return (
    <Stage
      width={width}
      height={(width * SLIDE_H) / SLIDE_W}
      scaleX={scale}
      scaleY={scale}
      onMouseDown={(e) => e.target === e.target.getStage() && onSelect(null)}
      onTouchStart={(e) => e.target === e.target.getStage() && onSelect(null)}
      aria-label={label}
      role="img"
    >
      <Layer ref={layer}>
        <Rect x={0} y={0} width={SLIDE_W} height={SLIDE_H} fill={slide.background ?? "#FFFFFF"} onMouseDown={() => onSelect(null)} />
        {slide.elements.map((e) => (
          <ElementNode key={e.id} element={e} onSelect={onSelect} onChange={onChange} />
        ))}
        <Transformer
          ref={transformer}
          rotateEnabled={false}
          keepRatio={false}
          flipEnabled={false}
          anchorSize={10}
          borderStroke="#2563EB"
          anchorStroke="#2563EB"
          boundBoxFunc={(oldBox, newBox) => (newBox.width < MIN_SIZE * scale || newBox.height < MIN_SIZE * scale ? oldBox : newBox)}
        />
      </Layer>
    </Stage>
  );
}

function ElementNode({
  element: e,
  onSelect,
  onChange,
}: {
  element: SlideElement;
  onSelect: (id: string) => void;
  onChange: (id: string, box: { x: number; y: number; w: number; h: number }) => void;
}) {
  const commit = (node: Konva.Node) => {
    const box = clampBox({ ...e, x: node.x(), y: node.y(), w: e.w * node.scaleX(), h: e.h * node.scaleY() });
    node.scale({ x: 1, y: 1 });
    node.position({ x: box.x, y: box.y });
    onChange(e.id, { x: box.x, y: box.y, w: box.w, h: box.h });
  };

  return (
    <Group
      id={e.id}
      x={e.x}
      y={e.y}
      draggable
      dragBoundFunc={function (this: Konva.Node, pos) {
        // pos — в пикселях экрана; ограничиваем внутри слайда с учётом масштаба.
        const stage = this.getStage();
        const s = stage ? stage.scaleX() : 1;
        return {
          x: Math.min(Math.max(pos.x, 0), (SLIDE_W - e.w) * s),
          y: Math.min(Math.max(pos.y, 0), (SLIDE_H - e.h) * s),
        };
      }}
      onMouseDown={() => onSelect(e.id)}
      onTap={() => onSelect(e.id)}
      onDragEnd={(ev) => commit(ev.target)}
      onTransformEnd={(ev) => commit(ev.target)}
    >
      {e.type === "shape" ? (
        e.shape === "ellipse" ? (
          <Ellipse x={e.w / 2} y={e.h / 2} radiusX={e.w / 2} radiusY={e.h / 2} fill={e.fill ?? undefined} stroke={e.stroke ?? undefined} strokeWidth={e.stroke ? 2 : 0} />
        ) : (
          <Rect width={e.w} height={e.h} fill={e.fill ?? undefined} stroke={e.stroke ?? undefined} strokeWidth={e.stroke ? 2 : 0} />
        )
      ) : (
        <>
          {/* Прозрачная подложка: текст выбирается кликом по всей рамке, а не только по буквам. */}
          <Rect width={e.w} height={e.h} fill="rgba(0,0,0,0)" />
          <Text
            width={e.w}
            height={e.h}
            text={e.bullets ? lines(e.text).map((l) => `•  ${l}`).join("\n") : e.text}
            fontSize={e.fontSize ?? 20}
            fontFamily={SLIDE_FONT}
            fontStyle={[e.italic ? "italic" : "", e.bold ? "bold" : ""].join(" ").trim() || "normal"}
            align={e.align ?? "left"}
            fill={e.color ?? "#0F172A"}
            lineHeight={1.25}
            wrap="word"
            ellipsis
          />
        </>
      )}
    </Group>
  );
}
