/**
 * Minimal syntax highlighting for widget templates.
 *
 * Hand-made on purpose: the template grammar is a restricted subset (tags,
 * static/bound attributes, directives, `{{ }}`, comments), so a small
 * scanner is exact for what can appear and costs nothing at runtime —
 * no highlight.js/Prism/Shiki weight in the desktop bundle, and directive
 * vs attribute coloring that generic HTML highlighters do not offer.
 * The scanner emits plain tokens; the editor renders them as text nodes,
 * so template source can never become live markup.
 */

import type { CodeEditorToken } from '@remakelive/ui/advanced';

function isTagStart(source: string, index: number): boolean {
  const next = source[index + 1];
  return next !== undefined && (next === '/' || next === '!' || /[A-Za-z]/.test(next));
}

export function tokenizeTemplate(source: string): CodeEditorToken[] {
  const tokens: CodeEditorToken[] = [];
  const emit = (kind: string | null, start: number, stop: number) => {
    if (stop <= start) return;
    // Script punctuation arrives one character at a time. Merge adjacent runs
    // so a long expression only produces a handful of DOM nodes.
    const previous = tokens.at(-1);
    const text = source.slice(start, stop);
    if (previous && previous.kind === kind) previous.text += text;
    else tokens.push({ kind, text });
  };
  let index = 0;
  while (index < source.length) {
    if (source.startsWith('<!--', index)) {
      const end = source.indexOf('-->', index + 4);
      const stop = end < 0 ? source.length : end + 3;
      emit('tk-comment', index, stop);
      index = stop;
      continue;
    }
    if (source.startsWith('{{', index)) {
      const end = source.indexOf('}}', index + 2);
      const stop = end < 0 ? source.length : end + 2;
      emit('tk-interp', index, stop);
      index = stop;
      continue;
    }
    if (source.startsWith('<script', index) && /[\s/>]/.test(source[index + 7] ?? '')) {
      // Script bodies are code, not template: the tags tokenize as
      // usual, the body gets the small JS/TS scanner below so `<`/`{{`
      // inside code cannot create bogus tag or interpolation tokens.
      index = tokenizeTag(source, index, emit);
      const close = source.indexOf('</script', index);
      const stop = close < 0 ? source.length : close;
      tokenizeScriptBody(source, index, stop, emit);
      index = stop;
      continue;
    }
    if (source[index] === '<' && isTagStart(source, index)) {
      index = tokenizeTag(source, index, emit);
      continue;
    }
    const nextTag = source.indexOf('<', index + 1);
    const nextInterp = source.indexOf('{{', index + 1);
    const stops = [nextTag, nextInterp].filter((value) => value >= 0);
    const stop = stops.length > 0 ? Math.min(...stops) : source.length;
    emit(null, index, stop);
    index = stop;
  }
  return tokens;
}

type Emit = (kind: string | null, start: number, stop: number) => void;

const SCRIPT_KEYWORDS = new Set([
  'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally',
  'for', 'from', 'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof',
  'interface', 'let', 'new', 'null', 'of', 'readonly', 'return', 'set', 'static',
  'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined',
  'var', 'void', 'while', 'yield',
]);

const SCRIPT_TYPES = new Set([
  'any', 'bigint', 'boolean', 'never', 'number', 'object', 'string', 'symbol', 'unknown',
]);

/**
 * Minimal JS/TS scanner for `<script setup>` bodies: comments, strings
 * (template literals consumed whole), numbers, keywords and types are
 * classified; everything else stays plain. Hand-rolled on purpose —
 * the editor's token invariants (lossless concatenation) are what a library highlighter (HTML-string output, extra
 * bundle weight) cannot preserve here.
 */
function tokenizeScriptBody(source: string, start: number, stop: number, emit: Emit): void {
  let index = start;
  while (index < stop) {
    const char = source[index] ?? '';
    if (char === '/' && source[index + 1] === '/') {
      const end = source.indexOf('\n', index + 2);
      const tokenStop = end < 0 || end > stop ? stop : end;
      emit('tk-comment', index, tokenStop);
      index = tokenStop;
      continue;
    }
    if (char === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      const tokenStop = end < 0 ? stop : Math.min(end + 2, stop);
      emit('tk-comment', index, tokenStop);
      index = tokenStop;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      let cursor = index + 1;
      while (cursor < stop) {
        const inside = source[cursor] ?? '';
        if (inside === '\\') {
          cursor += 2;
          continue;
        }
        cursor += 1;
        if (inside === char) break;
      }
      emit('tk-string', index, Math.min(cursor, stop));
      index = Math.min(cursor, stop);
      continue;
    }
    if (/[0-9]/.test(char)) {
      let cursor = index;
      while (cursor < stop && /[0-9a-fA-FxXoObBeE._]/.test(source[cursor] ?? '')) cursor += 1;
      emit('tk-number', index, cursor);
      index = cursor;
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      let cursor = index;
      while (cursor < stop && /[A-Za-z0-9_$]/.test(source[cursor] ?? '')) cursor += 1;
      const word = source.slice(index, cursor);
      const kind = SCRIPT_KEYWORDS.has(word)
        ? 'tk-keyword'
        : SCRIPT_TYPES.has(word) || /^[A-Z]/.test(word)
          ? 'tk-type'
          : null;
      emit(kind, index, cursor);
      index = cursor;
      continue;
    }
    emit(null, index, index + 1);
    index += 1;
  }
}

function tokenizeTag(source: string, start: number, emit: Emit): number {
  let index = start;
  emit('tk-tag', index, index + 1);
  index += 1;
  if (source[index] === '/') {
    emit('tk-tag', index, index + 1);
    index += 1;
  }
  const nameStart = index;
  while (index < source.length && /[A-Za-z0-9-]/.test(source[index] ?? '')) index += 1;
  emit('tk-tag', nameStart, index);
  while (index < source.length) {
    const char = source[index] ?? '';
    if (char === '>') {
      emit('tk-tag', index, index + 1);
      return index + 1;
    }
    if (char === '/' && source[index + 1] === '>') {
      emit('tk-tag', index, index + 2);
      return index + 2;
    }
    if (char === '/') {
      // A stray slash inside a malformed tag is not a self-close marker.
      // Consume it explicitly: attribute scanning stops at '/', so without
      // this branch an intermediate edit such as `<p</template>` loops forever.
      emit(null, index, index + 1);
      index += 1;
      continue;
    }
    if (/\s/.test(char)) {
      emit(null, index, index + 1);
      index += 1;
      continue;
    }
    const attrStart = index;
    while (index < source.length && !/[\s=/>]/.test(source[index] ?? '')) index += 1;
    const attrName = source.slice(attrStart, index);
    const directive = attrName.startsWith('@') || attrName.startsWith(':') || attrName.startsWith('v-');
    emit(directive ? 'tk-dir' : 'tk-attr', attrStart, index);
    let lookahead = index;
    while (lookahead < source.length && /\s/.test(source[lookahead] ?? '')) lookahead += 1;
    if (source[lookahead] !== '=') continue;
    emit(null, index, lookahead + 1);
    index = lookahead + 1;
    while (index < source.length && /\s/.test(source[index] ?? '')) {
      emit(null, index, index + 1);
      index += 1;
    }
    const quote = source[index];
    if (quote === '"' || quote === "'") {
      const valueStart = index;
      index += 1;
      while (index < source.length && source[index] !== quote) index += 1;
      index = Math.min(index + 1, source.length);
      emit('tk-string', valueStart, index);
    }
  }
  return index;
}
