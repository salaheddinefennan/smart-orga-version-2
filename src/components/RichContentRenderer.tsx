import React, { useMemo } from 'react';
import { isSafeRichUrl, sanitizeRichHtml } from '../lib/tripContent';
import { SmartImage } from './SmartImage';

interface RichContentRendererProps {
  content: string;
  dir?: 'ltr' | 'rtl';
  className?: string;
}

function isSimplePlainText(str: string): boolean {
  return !/<[a-z][\s\S]*>/i.test(str);
}

function renderDomNode(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Strictly block unsafe/disallowed elements
  if (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'iframe' ||
    tag === 'object' ||
    tag === 'embed' ||
    tag === 'svg' ||
    tag === 'form' ||
    tag === 'input' ||
    tag === 'button'
  ) {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    renderDomNode(child, `${key}-${idx}`),
  );

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'h1':
    case 'h2':
      return (
        <h3
          key={key}
          className="text-lg sm:text-xl font-bold text-slate-900 mt-5 mb-2 first:mt-0 leading-snug"
        >
          {children}
        </h3>
      );
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h4
          key={key}
          className="text-base font-bold text-slate-900 mt-4 mb-1.5 first:mt-0 leading-snug"
        >
          {children}
        </h4>
      );
    case 'p':
      return (
        <p key={key} className="text-slate-700 leading-relaxed mb-3 last:mb-0">
          {children}
        </p>
      );
    case 'div':
      return (
        <div key={key} className="text-slate-700 leading-relaxed mb-2.5 last:mb-0">
          {children}
        </div>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-bold text-slate-900">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <span key={key} className="underline underline-offset-2">
          {children}
        </span>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="border-s-4 border-[#2D73A5]/40 bg-slate-50/70 ps-4 pe-3 py-2.5 my-3 rounded-e-lg text-slate-700 italic"
        >
          {children}
        </blockquote>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc ps-5 space-y-1.5 my-3 text-slate-700">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal ps-5 space-y-1.5 my-3 text-slate-700">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className="leading-relaxed">
          {children}
        </li>
      );
    case 'a': {
      const rawHref = el.getAttribute('href') || '';
      if (!isSafeRichUrl(rawHref)) {
        return <React.Fragment key={key}>{children}</React.Fragment>;
      }
      const isInternal = rawHref.startsWith('/') && !rawHref.startsWith('//');
      return (
        <a
          key={key}
          href={rawHref}
          target={isInternal ? undefined : '_blank'}
          rel={isInternal ? undefined : 'noopener noreferrer'}
          className="text-[#2D73A5] font-semibold underline underline-offset-2 hover:text-[#235D87]"
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const rawSrc = el.getAttribute('src') || '';
      if (!isSafeRichUrl(rawSrc)) return null;
      const alt = el.getAttribute('alt') || '';
      return (
        <figure key={key} className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <SmartImage
            src={rawSrc}
            alt={alt}
            className="w-full max-h-[420px] object-cover"
          />
          {alt && (
            <figcaption className="px-3 py-2 text-xs text-slate-500 bg-white border-t border-slate-100">
              {alt}
            </figcaption>
          )}
        </figure>
      );
    }
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export const RichContentRenderer: React.FC<RichContentRendererProps> = ({
  content,
  dir,
  className = '',
}) => {
  const renderedNodes = useMemo(() => {
    const trimmed = (content || '').trim();
    if (!trimmed) return null;

    if (isSimplePlainText(trimmed)) {
      const paragraphs = trimmed.split(/\n{2,}/).filter((p) => p.trim().length > 0);
      return paragraphs.map((p, idx) => (
        <p key={`plain-${idx}`} className="text-slate-700 leading-relaxed mb-3 last:mb-0 whitespace-pre-line">
          {p.trim()}
        </p>
      ));
    }

    const sanitized = sanitizeRichHtml(trimmed);
    if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
      return <p className="text-slate-700 leading-relaxed">{sanitized.replace(/<[^>]+>/g, ' ')}</p>;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitized, 'text/html');
    return Array.from(doc.body.childNodes).map((node, idx) => renderDomNode(node, `rc-${idx}`));
  }, [content]);

  if (!renderedNodes) return null;

  return (
    <div dir={dir} className={`text-[15px] sm:text-base text-slate-700 ${className}`}>
      {renderedNodes}
    </div>
  );
};
