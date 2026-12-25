import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StudyText } from './study-text';

type PromptBlock =
  | { kind: 'line'; label?: string; text: string; item: boolean }
  | { kind: 'match'; columns: { title: string; items: string[] }[] }
  | { kind: 'table'; headings: string[]; rows: string[][] };

function promptBlocks(prompt: string): PromptBlock[] {
  const lines = prompt.split(/\r?\n/);
  const blocks: PromptBlock[] = [];

  // Papers use both one item per line and comma-separated lists. A comma
  // inside an item (e.g. a chemical name) is not a separator.
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const first = line.match(/^(List I:)\s+(.+)$/i);
    const second = lines[i + 1]?.match(/^(List II:)\s+(.+)$/i);
    if (first && second) {
      const left = first[2].split(/,\s+(?=(?:\([a-e]\)|[A-E])\s)/i);
      const right = second[2].split(/,\s+(?=(?:\([ivx]+\)|[IVX]+)\s)/i);
      if (left.length > 1 && left.length === right.length) {
        blocks.push({
          kind: 'match',
          columns: [{ title: first[1], items: left }, { title: second[1], items: right }],
        });
        i++;
        continue;
      }
    }

    if (/^\(a\) /i.test(lines[i + 1])) {
      const left = lines.slice(i + 1, i + 5);
      const right = lines.slice(i + 6, i + 10);
      const labels = ['a', 'b', 'c', 'd', 'i', 'ii', 'iii', 'iv'];
      const items = [...left, ...right];
      if (items.length === labels.length && items.every((s, n) => s.startsWith('(' + labels[n] + ') '))) {
        blocks.push({
          kind: 'match',
          columns: [{ title: line, items: left }, { title: lines[i + 5], items: right }],
        });
        i += 9;
        continue;
      }
    }

    // A proportional font can't align space-padded binary truth tables.
    if (/^[A-Z](?:\s+[A-Z])+$/.test(line)) {
      const headings = line.split(/\s+/);
      const rows: string[][] = [];
      while (/^[01](?:\s+[01])+$/.test(lines[i + rows.length + 1])) {
        rows.push(lines[i + rows.length + 1].split(/\s+/));
      }
      if (rows.length && rows.every((row) => row.length === headings.length)) {
        blocks.push({ kind: 'table', headings, rows });
        i += rows.length;
        continue;
      }
    }

    // Unknown formats stay readable as their original text. Never interpret
    // extracted paper content as HTML or guess an answer from its wording.
    const label = line.match(/^(Statement (?:I{1,2}|[12]):|Assertion \(A\):|Reason \(R\):|\([a-eA-E]\)|[A-E]\.)\s+/);
    blocks.push({
      kind: 'line',
      label: label?.[1],
      text: label ? line.slice(label[0].length) : line,
      item: !!label && !label[1].endsWith(':'),
    });
  }
  return blocks;
}

@Component({
  selector: 'app-question-prompt',
  imports: [StudyText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './question-prompt.html',
  styleUrl: './question-prompt.css',
})
export class QuestionPrompt {
  readonly prompt = input.required<string>();
  protected readonly blocks = computed(() => promptBlocks(this.prompt()));
}
