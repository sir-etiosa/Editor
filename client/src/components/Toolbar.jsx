function Btn({ editor, label, title, active, onClick, disabled }) {
  return (
    <button
      type="button"
      className={`tool ${active ? 'active' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled || !editor.isEditable}
      onMouseDown={(e) => e.preventDefault() /* keep the editor's selection */}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

const BLOCKS = [
  { value: 'p', label: 'Normal text' },
  { value: '1', label: 'Heading 1' },
  { value: '2', label: 'Heading 2' },
  { value: '3', label: 'Heading 3' },
];

export default function Toolbar({ editor }) {
  if (!editor) return null;
  const c = () => editor.chain().focus();
  const block = [1, 2, 3].find((level) => editor.isActive('heading', { level }))?.toString() ?? 'p';

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <Btn editor={editor} label="↶" title="Undo (Ctrl+Z)" onClick={() => c().undo().run()} disabled={!editor.can().undo()} />
      <Btn editor={editor} label="↷" title="Redo (Ctrl+Shift+Z)" onClick={() => c().redo().run()} disabled={!editor.can().redo()} />
      <span className="sep" />
      <select
        className="block-select"
        aria-label="Text style"
        value={block}
        disabled={!editor.isEditable}
        onChange={(e) =>
          e.target.value === 'p' ? c().setParagraph().run() : c().setHeading({ level: Number(e.target.value) }).run()
        }
      >
        {BLOCKS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
      </select>
      <span className="sep" />
      <Btn editor={editor} label={<b>B</b>} title="Bold (Ctrl+B)" active={editor.isActive('bold')} onClick={() => c().toggleBold().run()} />
      <Btn editor={editor} label={<i>I</i>} title="Italic (Ctrl+I)" active={editor.isActive('italic')} onClick={() => c().toggleItalic().run()} />
      <Btn editor={editor} label={<u>U</u>} title="Underline (Ctrl+U)" active={editor.isActive('underline')} onClick={() => c().toggleUnderline().run()} />
      <Btn editor={editor} label={<s>S</s>} title="Strikethrough" active={editor.isActive('strike')} onClick={() => c().toggleStrike().run()} />
      <span className="sep" />
      <Btn editor={editor} label="• List" title="Bulleted list" active={editor.isActive('bulletList')} onClick={() => c().toggleBulletList().run()} />
      <Btn editor={editor} label="1. List" title="Numbered list" active={editor.isActive('orderedList')} onClick={() => c().toggleOrderedList().run()} />
      <Btn editor={editor} label="❝" title="Quote" active={editor.isActive('blockquote')} onClick={() => c().toggleBlockquote().run()} />
    </div>
  );
}
