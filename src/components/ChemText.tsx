'use client';

import React from 'react';

interface ChemTextProps {
  text: string;
  className?: string;
}

function formatChemicalSegment(segment: string, keyPrefix: string): React.ReactNode[] {
  const normalized = segment
    .replace(/<=>/g, ' ⇌ ')
    .replace(/->/g, ' → ')
    .replace(/=>/g, ' ⇒ ')
    .replace(/\\rightleftharpoons/g, ' ⇌ ')
    .replace(/\\rightarrow/g, ' → ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\$/g, '');

  // Match explicit ^{...} or ^token, _{...}, or chemical element/ion subscripts like H2, SO4, O2, 3+
  const tokenRegex =
    /(\^\{[^}]+\}|\^[A-Za-z0-9+-]+|_\{[^}]+\}|(?:[A-Z][a-z]?|\))(\d+)(?=\s|[.,:;!?)\]]|$|[A-Z(])|(?:[A-Z][a-z]?)(\d+)(?=[A-Z(]))/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(normalized.slice(lastIndex, match.index));
    }

    const fullMatch = match[0];
    if (fullMatch.startsWith('^')) {
      const supVal = fullMatch.startsWith('^{')
        ? fullMatch.slice(2, -1)
        : fullMatch.slice(1);
      nodes.push(
        <sup key={`${keyPrefix}-sup-${idx++}`} className="text-[0.72em] leading-none">
          {supVal}
        </sup>
      );
    } else if (fullMatch.startsWith('_{')) {
      const subVal = fullMatch.slice(2, -1);
      nodes.push(
        <sub key={`${keyPrefix}-sub-${idx++}`} className="text-[0.72em] leading-none">
          {subVal}
        </sub>
      );
    } else if (match[2]) {
      // e.g. H2 followed by space/punctuation or O4 followed by space
      const prefix = fullMatch.slice(0, fullMatch.length - match[2].length);
      nodes.push(prefix);
      nodes.push(
        <sub key={`${keyPrefix}-sub-${idx++}`} className="text-[0.72em] leading-none">
          {match[2]}
        </sub>
      );
    } else if (match[3]) {
      // e.g. H2SO4 -> H, sub(2), SO4
      const prefix = fullMatch.slice(0, fullMatch.length - match[3].length);
      nodes.push(prefix);
      nodes.push(
        <sub key={`${keyPrefix}-sub-${idx++}`} className="text-[0.72em] leading-none">
          {match[3]}
        </sub>
      );
    } else {
      nodes.push(fullMatch);
    }

    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < normalized.length) {
    nodes.push(normalized.slice(lastIndex));
  }

  return nodes;
}

export default function ChemText({ text, className = '' }: ChemTextProps) {
  if (!text) return null;

  const parts = text.split(/(\$[^$]+\$)/g);

  return (
    <span className={className}>
      {parts.map((part, i) => (
        <React.Fragment key={i}>{formatChemicalSegment(part, `p${i}`)}</React.Fragment>
      ))}
    </span>
  );
}
