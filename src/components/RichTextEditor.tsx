import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  RemoveFormatting,
  X,
} from 'lucide-react';
import { escapeHtml, isSafeRichUrl, sanitizeRichHtml } from '../lib/tripContent';
import type { MediaAsset } from '../types/smartorga';

interface RichTextEditorProps {
  label: string;
  value: string;
  onChange: (nextHtml: string) => void;
  placeholder?: string;
  dir?: 'ltr' | 'rtl';
  minHeightClass?: string;
  media?: MediaAsset[];
  onOpenMediaPicker?: (onInsertUrl: (url: string, alt?: string) => void) => void;
}

function normalizeInitialHtml(val: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return '';
  if (!/<[a-z][\s\S]*>/i.test(trimmed)) {
    return trimmed
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br />')}</p>`)
      .join('');
  }
  return sanitizeRichHtml(trimmed);
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  label,
  value,
  onChange,
  placeholder,
  dir = 'ltr',
  minHeightClass = 'min-h-[170px]',
  onOpenMediaPicker,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const savedSelectionRef = useRef<Range | null>(null);

  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastEmittedRef.current === value) return;
    const normalized = normalizeInitialHtml(value);
    if (el.innerHTML !== normalized) {
      el.innerHTML = normalized;
    }
    lastEmittedRef.current = value;
  }, [value]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
  };

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const cleaned = sanitizeRichHtml(raw);
    // Treat empty placeholder markup as empty string
    const textOnly = cleaned.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, '').trim();
    const hasImg = /<img\b/i.test(cleaned);
    const nextVal = textOnly || hasImg ? cleaned : '';
    lastEmittedRef.current = nextVal;
    onChange(nextVal);
  };

  const execCmd = (command: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, val);
    emitChange();
  };

  const insertHtmlAtCursor = (html: string) => {
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!isSafeRichUrl(cleanUrl)) return;
    const labelText = linkText.trim() || cleanUrl;
    insertHtmlAtCursor(
      `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labelText)}</a> `,
    );
    setLinkUrl('');
    setLinkText('');
    setLinkPopoverOpen(false);
  };

  const handleInsertImageUrl = (urlToInsert: string, altToInsert = '') => {
    const cleanUrl = urlToInsert.trim();
    if (!isSafeRichUrl(cleanUrl)) return;
    insertHtmlAtCursor(
      `<p><img src="${escapeHtml(cleanUrl)}" alt="${escapeHtml(altToInsert)}" /></p>`,
    );
    setImageUrl('');
    setImageAlt('');
    setImagePopoverOpen(false);
  };

  return (
    <div className="space-y-1.5" dir={dir}>
      <label className="block text-xs font-semibold text-slate-700">{label}</label>
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-[#2D73A5] focus-within:ring-2 focus-within:ring-[#2D73A5]/15 transition-all">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
          <button
            type="button"
            title="Titre (H2)"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('formatBlock', '<h2>');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Heading2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Sous-titre (H3)"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('formatBlock', '<h3>');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Heading3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Paragraphe"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('formatBlock', '<p>');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Pilcrow className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-200 mx-0.5" />

          <button
            type="button"
            title="Gras"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('bold');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Italique"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('italic');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-200 mx-0.5" />

          <button
            type="button"
            title="Liste à puces"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('insertUnorderedList');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Liste numérotée"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('insertOrderedList');
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>

          <span className="h-4 w-px bg-slate-200 mx-0.5" />

          <button
            type="button"
            title="Insérer un lien"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
              const selectedText = window.getSelection()?.toString() || '';
              setLinkText(selectedText);
              setImagePopoverOpen(false);
              setLinkPopoverOpen((o) => !o);
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Insérer une image"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
              if (onOpenMediaPicker) {
                onOpenMediaPicker((url, alt) => handleInsertImageUrl(url, alt || ''));
              } else {
                setLinkPopoverOpen(false);
                setImagePopoverOpen((o) => !o);
              }
            }}
            className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Effacer la mise en forme"
            onMouseDown={(e) => {
              e.preventDefault();
              execCmd('removeFormat');
            }}
            className="p-1.5 rounded-md text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer ms-auto"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inline Link Insertion Bar */}
        {linkPopoverOpen && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-sky-50/70 px-3 py-2 text-xs">
            <input
              type="url"
              dir="ltr"
              placeholder="https://... ou /sejours"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
            />
            <input
              type="text"
              placeholder="Texte du lien"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              className="flex-1 min-w-[120px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              onClick={handleInsertLink}
              className="rounded-lg bg-[#2D73A5] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              Insérer
            </button>
            <button
              type="button"
              onClick={() => setLinkPopoverOpen(false)}
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Image URL Bar (fallback when no picker callback passed) */}
        {imagePopoverOpen && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-emerald-50/70 px-3 py-2 text-xs">
            <input
              type="url"
              dir="ltr"
              placeholder="URL de l’image (https://... ou /uploads/...)"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
            />
            <input
              type="text"
              placeholder="Légende / alt (optionnel)"
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              className="flex-1 min-w-[120px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => handleInsertImageUrl(imageUrl, imageAlt)}
              className="rounded-lg bg-[#119C63] px-3 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              Ajouter
            </button>
            <button
              type="button"
              onClick={() => setImagePopoverOpen(false)}
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Editable Area */}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={() => {
            saveSelection();
            emitChange();
          }}
          data-placeholder={placeholder || ''}
          className={`w-full px-3.5 py-3 text-xs sm:text-sm text-slate-800 leading-relaxed outline-none ${minHeightClass} max-h-[380px] overflow-y-auto [&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-slate-400 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mt-2 [&_h2]:mb-1 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-slate-900 [&_h3]:mt-2 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:ps-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:ps-5 [&_ol]:my-1.5 [&_a]:text-[#2D73A5] [&_a]:underline [&_img]:max-h-48 [&_img]:rounded-lg [&_img]:my-2`}
        />
      </div>
    </div>
  );
};
