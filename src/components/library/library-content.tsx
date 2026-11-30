"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { contentClass, editorExtensions } from "@/components/documents/document-editor";
import { PresentationViewer } from "@/components/presentations/presentation-viewer";
import type { Dictionary } from "@/i18n/dictionaries";
import { libraryImageSrc } from "@/lib/public-library";
import { isDeck } from "@/lib/slides";

/** Содержимое материала только для чтения: слайды — просмотр презентации, документ — Tiptap без правки. */
export function LibraryContent({ itemId, schema, content, title, tp }: { itemId: string; schema: string; content: unknown; title: string; tp: Dictionary["presentation"] }) {
  if (schema === "slides-v1") {
    return isDeck(content) ? <PresentationViewer deck={content} t={tp} imageSrc={libraryImageSrc(itemId)} /> : null;
  }

  return <ReadOnlyDocument content={content} title={title} />;
}

function ReadOnlyDocument({ content, title }: { content: unknown; title: string }) {
  const editor = useEditor({
    extensions: editorExtensions,
    content: content as object,
    editable: false,
    immediatelyRender: false,
    editorProps: { attributes: { class: contentClass, "aria-label": title, role: "document" } },
  });
  return (
    <div className="border border-border bg-card" data-testid="library-document">
      <EditorContent editor={editor} />
    </div>
  );
}
