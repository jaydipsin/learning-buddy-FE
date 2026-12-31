import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { StudyText } from '../../mock-test/study-text';

type Block =
  | { kind: 'heading' | 'paragraph' | 'formula'; text: string }
  | { kind: 'ordered' | 'bullets'; items: string[] }
  | { kind: 'table'; headings: string[]; rows: string[][] };

function cells(line: string) {
  return line.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
}

function blocks(source: string): Block[] {
  const lines = source.split(/\r?\n/).map(line => line.trim());
  const result: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.startsWith('\x60\x60\x60') || /^-{3,}$/.test(line)) continue;

    if (line.includes('|') && lines[i + 1]?.includes('|')) {
      const headings = cells(line);
      const divider = cells(lines[i + 1]);
      if (headings.length === divider.length && divider.every(cell => /^:?-{2,}:?$/.test(cell))) {
        i++;
        const rows: string[][] = [];
        while (lines[i + 1]?.includes('|')) {
          const row = cells(lines[i + 1]);
          if (row.length !== headings.length) break;
          rows.push(row);
          i++;
        }
        result.push({ kind: 'table', headings, rows });
        continue;
      }
    }

    const item = line.match(/^(\d+[.)]|[-*+•])\s+(.+)$/);
    if (item) {
      const kind = /^\d/.test(item[1]) ? 'ordered' : 'bullets';
      const previous = result.at(-1);
      if (previous?.kind === kind) previous.items.push(item[2]);
      else result.push({ kind, items: [item[2]] });
    } else if (/^#{1,6}\s/.test(line) || /^\*\*[^*]+\*\*$/.test(line)) {
      result.push({ kind: 'heading', text: line.replace(/^#{1,6}\s+|^\*\*|\*\*$/g, '') });
    } else if (/^\$\$.+\$\$$|^\\\[.+\\\]$/.test(line)) {
      result.push({ kind: 'formula', text: line.slice(2, -2) });
    } else {
      result.push({ kind: 'paragraph', text: line });
    }
  }
  return result;
}

const symbols: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', rightarrow: '→', leq: '≤', geq: '≥', neq: '≠',
};

// Only render a small set of text styles. All model-generated content stays text.
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|__[^_]+__|\x60[^\x60]+\x60|\\\(.+?\\\)|\$[^$\n]+\$)/g);
  return parts.filter(Boolean).map(part => {
    const bold = part.startsWith('**') || part.startsWith('__');
    const math = part.startsWith('\\(') || part.startsWith('$');
    const size = bold || part.startsWith('\\(') ? 2 : math || part.startsWith('\x60') ? 1 : 0;
    const value = size ? part.slice(size, -size) : part;
    const readable = value.replace(/\\(times|cdot|div|pm|rightarrow|leq|geq|neq)\b/g,
      (_, symbol: string) => symbols[symbol])
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
      .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
    return { bold, math, value: readable };
  });
}

@Component({
  selector: 'app-buddy-reply',
  imports: [StudyText, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './buddy-reply.html',
  styleUrl: './buddy-reply.css',
})
export class BuddyReply {
  readonly text = input.required<string>();
  protected readonly blocks = computed(() => blocks(this.text()));
  protected readonly inline = inline;
}
