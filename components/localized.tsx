import { cloneElement, Fragment, isValidElement, type ReactNode } from 'react';
import type { Lang } from '@/lib/locales';
import { normalizeText, translateText } from '@/lib/server-text';

/**
 * Server-side localization wrapper for pure presentational React trees.
 * It translates string children and a few human-facing attributes, and expands
 * pure function components (the audit page's table helpers) inline so their
 * text can be localized too. Do not use on components that call hooks.
 */
function walk(lang: Lang, node: ReactNode): ReactNode {
  if (typeof node === 'string') return translateText(lang, node);
  if (Array.isArray(node)) {
    return node.map((child, i) => <Fragment key={i}>{walk(lang, child)}</Fragment>);
  }
  if (!isValidElement(node)) return node;
  const el = node as any;
  if (node.type === Fragment) return <>{walk(lang, el.props.children)}</>;
  if (typeof node.type === 'function') {
    const rendered = (node.type as (props: any) => ReactNode)(el.props);
    return walk(lang, rendered);
  }
  const props = { ...el.props };
  for (const key of ['title', 'alt', 'aria-label', 'placeholder']) {
    if (typeof props[key] === 'string' && normalizeText(props[key])) {
      props[key] = translateText(lang, props[key]);
    }
  }
  if (props.children !== undefined) props.children = walk(lang, props.children);
  return cloneElement(el, props);
}

export default function Localized({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <>{walk(lang, children)}</>;
}
