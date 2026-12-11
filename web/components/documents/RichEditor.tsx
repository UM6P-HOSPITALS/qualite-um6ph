"use client";

import { useEffect } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { texteVersHtml } from "@/lib/documents";

// Éditeur « comme Word » du contenu des documents (rédacteur, Qualité,
// vérificateur) ; en lecture seule, il sert aussi à afficher le document.
export default function RichEditor({
  value,
  onChange,
  editable = true,
  minHeight = 380,
}: {
  value: string | null | undefined;
  onChange?: (html: string) => void;
  editable?: boolean;
  minHeight?: number;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Table.configure({ resizable: editable }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: texteVersHtml(value || ""),
    onUpdate: ({ editor }) => onChange?.(editor.isEmpty ? "" : editor.getHTML()),
  });

  // Contenu remplacé de l'extérieur (chargement, « Annuler les modifications »)
  useEffect(() => {
    if (!editor) return;
    const html = texteVersHtml(value || "");
    const actuel = editor.isEmpty ? "" : editor.getHTML();
    if (html !== actuel) editor.commands.setContent(html, false);
  }, [value, editor]);

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editable, editor]);

  return (
    <div className={`rich-editor${editable ? " rich-editor--edit" : ""}`}>
      {editable && editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="rich-content" style={{ minHeight: editable ? minHeight : undefined }} />
    </div>
  );
}

function Btn({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rich-btn${active ? " rich-btn--active" : ""}`}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="rich-sep" />;
}

function Toolbar({ editor }: { editor: Editor }) {
  const c = () => editor.chain().focus();
  const dansTableau = editor.isActive("table");
  return (
    <div className="rich-toolbar">
      <Btn title="Annuler" onClick={() => c().undo().run()} disabled={!editor.can().undo()}>
        <Undo2 size={16} />
      </Btn>
      <Btn title="Rétablir" onClick={() => c().redo().run()} disabled={!editor.can().redo()}>
        <Redo2 size={16} />
      </Btn>
      <Sep />
      <Btn title="Texte normal" onClick={() => c().setParagraph().run()} active={editor.isActive("paragraph")}>
        <Pilcrow size={16} />
      </Btn>
      <Btn title="Titre" onClick={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })}>
        <Heading2 size={16} />
      </Btn>
      <Btn title="Sous-titre" onClick={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })}>
        <Heading3 size={16} />
      </Btn>
      <Sep />
      <Btn title="Gras" onClick={() => c().toggleBold().run()} active={editor.isActive("bold")}>
        <Bold size={16} />
      </Btn>
      <Btn title="Italique" onClick={() => c().toggleItalic().run()} active={editor.isActive("italic")}>
        <Italic size={16} />
      </Btn>
      <Btn title="Souligné" onClick={() => c().toggleUnderline().run()} active={editor.isActive("underline")}>
        <UnderlineIcon size={16} />
      </Btn>
      <Sep />
      <Btn title="Liste à puces" onClick={() => c().toggleBulletList().run()} active={editor.isActive("bulletList")}>
        <List size={16} />
      </Btn>
      <Btn title="Liste numérotée" onClick={() => c().toggleOrderedList().run()} active={editor.isActive("orderedList")}>
        <ListOrdered size={16} />
      </Btn>
      <Sep />
      <Btn title="Aligner à gauche" onClick={() => c().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })}>
        <AlignLeft size={16} />
      </Btn>
      <Btn title="Centrer" onClick={() => c().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })}>
        <AlignCenter size={16} />
      </Btn>
      <Btn title="Aligner à droite" onClick={() => c().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })}>
        <AlignRight size={16} />
      </Btn>
      <Btn title="Justifier" onClick={() => c().setTextAlign("justify").run()} active={editor.isActive({ textAlign: "justify" })}>
        <AlignJustify size={16} />
      </Btn>
      <Sep />
      <Btn
        title="Insérer un tableau (3 × 3)"
        onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        <TableIcon size={16} />
        <span style={{ marginLeft: 4 }}>Tableau</span>
      </Btn>
      {dansTableau && (
        <>
          <Btn title="Ajouter une ligne en dessous" onClick={() => c().addRowAfter().run()}>+ Ligne</Btn>
          <Btn title="Ajouter une colonne à droite" onClick={() => c().addColumnAfter().run()}>+ Colonne</Btn>
          <Btn title="Supprimer la ligne" onClick={() => c().deleteRow().run()}>− Ligne</Btn>
          <Btn title="Supprimer la colonne" onClick={() => c().deleteColumn().run()}>− Colonne</Btn>
          <Btn title="Fusionner / scinder les cellules" onClick={() => c().mergeOrSplit().run()}>Fusionner</Btn>
          <Btn title="Supprimer le tableau" onClick={() => c().deleteTable().run()}>Supprimer le tableau</Btn>
        </>
      )}
    </div>
  );
}
