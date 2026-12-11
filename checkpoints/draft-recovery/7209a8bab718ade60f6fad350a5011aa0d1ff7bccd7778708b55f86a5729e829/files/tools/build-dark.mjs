#!/usr/bin/env node
// Builds dist/dark.css, the dark theme, from the light stylesheets.
//
// You do not normally run this yourself: tools/build-offline.mjs runs it first.
// To run it alone:            node tools/build-dark.mjs
// To convert one colour:      node tools/build-dark.mjs --color '#f0cf58'
//
// How it works
// - Every colour in the light stylesheets gets a dark twin, worked out with the
//   same maths as the old whole-page filter (invert, hue-rotate 180deg, a little
//   dimming). Pictures are left alone, so sprites keep their true colours.
// - A twin is the same rule with `html[data-theme="dark"]` in front, holding only
//   the colour-related declarations. All of them are copied, even ones without a
//   colour (`background: none`), so the twins override each other in the same
//   order as the light rules do.
// - Rules that already say `html[data-theme="dark"]` are hand-written dark rules.
//   Their colours are final (not converted). They are copied to the end of
//   dark.css so they win over the twins.
// - An element with class "lit" looks the same in both themes, with everything
//   inside it: no twin applies there. The home banner and the game scenes use it.
// - `/* dark: keep */` inside a rule keeps that rule's colours as written in dark mode.
// - Everything is wrapped in `@media screen`, so printing always uses the light look.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const DARK = 'html[data-theme="dark"]';
// Anything with class "lit" (and everything inside it) looks the same in both themes:
// the home banner, the game scenes, the drawn eggs and small icons.
const LIT = '.lit';
// Rules written only for the home banner need no twin at all.
const inIsland = (selector) => /\.hero(?![\w])/.test(selector);
// Every twin ends with this, so it never reaches a "lit" element.
const OUTSIDE = ':not(' + LIT + ',' + LIT + ' *)';
// Hand-written dark rules get the same weight as twins, so they win by coming last.
const BOOST = ':not(' + LIT + ' *)';
const outside = (selector) => {
  const tail = selector.match(/(::[\w-]+(\([^)]*\))?|:(before|after|first-line|first-letter))$/);
  return tail ? selector.slice(0, tail.index) + OUTSIDE + tail[0] : selector + OUTSIDE;
};

/* ---------- colour maths ---------- */
const clamp = (v) => Math.min(1, Math.max(0, v));
// invert(1) hue-rotate(180deg) brightness(0.93) contrast(0.96), as a browser applies them
export function darken([r, g, b]) {
  const x = 1 - r / 255,
    y = 1 - g / 255,
    z = 1 - b / 255;
  return [-0.574 * x + 1.43 * y + 0.144 * z, 0.426 * x + 0.43 * y + 0.144 * z, 0.426 * x + 1.43 * y - 0.856 * z]
    .map(clamp)
    .map((v) => Math.round(clamp((clamp(v * 0.93) - 0.5) * 0.96 + 0.5) * 255));
}
const hex2 = (v) => v.toString(16).padStart(2, '0');
const NAMED = { white: [255, 255, 255], black: [0, 0, 0] };
const OTHER_NAMES =
  /(?<![\w#.-])(red|green|blue|yellow|orange|purple|pink|gr[ae]y|gold|silver|navy|teal|aqua|cyan|magenta|lime|maroon|olive|brown|beige|ivory|coral|salmon|khaki|crimson|indigo|violet|tan|tomato|orchid|plum|lavender|turquoise|fuchsia)(?![\w(-])/i;
const HEX = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z])/gi;
const RGB = /rgba?\(([^()]*)\)/gi;
const hasColour = (value) => {
  const bare = value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, '');
  HEX.lastIndex = RGB.lastIndex = 0;
  return HEX.test(bare) || RGB.test(bare) || /(?<![\w#.-])(white|black)(?![\w(-])/i.test(bare);
};
function convertHex(digits) {
  let d = digits.toLowerCase();
  if (d.length <= 4) d = [...d].map((c) => c + c).join('');
  const out = darken([0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16)));
  return '#' + out.map(hex2).join('') + d.slice(6);
}
function convertValue(value, where, wholeWordOnly = false) {
  const kept = [];
  let v = value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, (m) => '\u0001' + (kept.push(m) - 1) + '\u0002');
  v = v.replace(HEX, (m, digits) => convertHex(digits));
  v = v.replace(RGB, (m, inner) => {
    const parts = inner.trim().split(/[\s,/]+/);
    if (parts.length < 3 || parts.some((p) => !/^[\d.]+%?$/.test(p))) throw new Error('Cannot convert ' + m + ' in ' + where);
    const [r, g, b] = parts.slice(0, 3).map((p) => (p.endsWith('%') ? parseFloat(p) * 2.55 : parseFloat(p)));
    return 'rgb(' + darken([r, g, b]).join(' ') + (parts[3] ? ' / ' + parts[3] : '') + ')';
  });
  if (wholeWordOnly) {
    if (NAMED[v.toLowerCase()]) v = '#' + darken(NAMED[v.toLowerCase()]).map(hex2).join('');
  } else {
    if (OTHER_NAMES.test(v)) throw new Error('Unknown colour name in "' + value + '" (' + where + '). Use a hex colour, or add the name to NAMED in tools/build-dark.mjs.');
    v = v.replace(/(?<![\w#.-])(white|black)(?![\w(-])/gi, (m) => '#' + darken(NAMED[m.toLowerCase()]).map(hex2).join(''));
  }
  return v.replace(/\u0001(\d+)\u0002/g, (m, i) => kept[+i]);
}

/* ---------- a small CSS reader, enough for these stylesheets ---------- */
function scan(text, from, stops) {
  let quote = null,
    paren = 0;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (!paren && stops.includes(ch)) return i;
  }
  return -1;
}
function split(text, separator) {
  const out = [];
  let start = 0;
  for (;;) {
    const at = scan(text, start, separator);
    if (at < 0) break;
    out.push(text.slice(start, at));
    start = at + 1;
  }
  out.push(text.slice(start));
  return out.map((part) => part.trim()).filter(Boolean);
}
function declarations(body, where) {
  return split(body, ';').map((text) => {
    const colon = text.indexOf(':');
    if (colon < 0) throw new Error('Cannot read "' + text + '" in ' + where);
    return [text.slice(0, colon).trim(), text.slice(colon + 1).trim()];
  });
}
function parse(css, file) {
  const nodes = [];
  let i = 0;
  for (;;) {
    const open = scan(css, i, '{;');
    if (open < 0) break;
    const prelude = css.slice(i, open).trim().replace(/\s+/g, ' ');
    if (css[open] === ';') {
      i = open + 1;
      continue;
    }
    let depth = 1,
      close = open,
      quote = null;
    while (depth) {
      const ch = css[++close];
      if (ch === undefined) throw new Error('Unclosed { after "' + prelude + '" in ' + file);
      if (quote) {
        if (ch === '\\') close++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') depth--;
    }
    const body = css.slice(open + 1, close);
    i = close + 1;
    if (/^@(media|supports|container|layer)\b/.test(prelude)) nodes.push({ type: 'group', prelude, children: parse(body, file) });
    else if (/^@(-webkit-)?keyframes\b/.test(prelude)) nodes.push({ type: 'keyframes', prelude, body });
    else if (prelude.startsWith('@')) nodes.push({ type: 'other', prelude });
    else {
      if (body.includes('{')) throw new Error('Nested rules are not supported: "' + prelude + '" in ' + file);
      nodes.push({ type: 'rule', selector: prelude, decls: declarations(body, prelude + ' in ' + file) });
    }
  }
  return nodes;
}

/* ---------- which declarations carry colour ---------- */
const FAMILY =
  /^(color|background(-.+)?|border(?!-(radius|collapse|spacing|(top|bottom|start|end)-(left|right|start|end)-radius)$)(-.+)?|outline(-.+)?|box-shadow|text-shadow|text-decoration(-.+)?|fill|stroke|accent-color|caret-color|column-rule(-.+)?|scrollbar-color|-webkit-text-fill-color|-webkit-text-stroke(-color)?|-webkit-tap-highlight-color)$/;
const isPrint = (prelude) => /^@media\b/.test(prelude) && /\bprint\b/.test(prelude) && !/\bscreen\b/.test(prelude);
const isDarkRule = (selector) => selector.includes('[data-theme');
const KEEP = '-x-dark';

function build() {
  const index = readFileSync(join(dist, 'index.html'), 'utf8');
  const files = [...index.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map((m) => m[1]).filter((name) => name !== 'dark.css');
  if (!files.length) throw new Error('No stylesheets found in dist/index.html');
  const sheets = files.map((file) => {
    const css = readFileSync(join(dist, file), 'utf8')
      .replace(/\/\*\s*dark:\s*keep\s*\*\//g, KEEP + ':keep;')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    return { file, nodes: parse(css, file) };
  });

  // Pass 1: custom properties that hold a colour somewhere
  const colourVars = new Set();
  const visit = (nodes, fn) =>
    nodes.forEach((node) => {
      if (node.type === 'group' && !isPrint(node.prelude)) visit(node.children, fn);
      else if (node.type === 'rule') fn(node);
    });
  sheets.forEach((sheet) =>
    visit(sheet.nodes, (rule) => {
      if (!isDarkRule(rule.selector)) rule.decls.forEach(([prop, value]) => prop.startsWith('--') && hasColour(value) && colourVars.add(prop));
    }),
  );

  // Pass 2: twins, hand-written dark rules, and notes for a person to read
  const notes = [];
  const rootVars = [];
  const serialise = (selector, decls) => selector + '{' + decls.map(([prop, value]) => prop + ':' + value).join(';') + '}';
  const twins = (nodes, file) => {
    const out = [];
    for (const node of nodes) {
      if (node.type === 'group') {
        if (isPrint(node.prelude)) continue;
        const inner = twins(node.children, file);
        if (inner.length) out.push(node.prelude + '{\n' + inner.join('\n') + '\n}');
      } else if (node.type === 'keyframes') {
        const steps = parse(node.body, file).filter((step) => step.type === 'rule');
        if (steps.some((step) => step.decls.some(([prop, value]) => FAMILY.test(prop.toLowerCase()) && hasColour(value))))
          notes.push(file + ': ' + node.prelude + ' has fixed colours, which stay the same in dark mode. Use var(--…) colours inside keyframes.');
      } else if (node.type === 'rule' && !isDarkRule(node.selector)) {
        const where = node.selector + ' in ' + file;
        node.decls.forEach(([prop, value]) => {
          if (prop.toLowerCase() === 'filter' && hasColour(value) && !inIsland(node.selector)) notes.push(file + ': ' + node.selector + ' has a colour inside filter; it is not converted.');
        });
        const keep = node.decls.some(([prop]) => prop === KEEP);
        const selectors = split(node.selector, ',').filter((selector) => !inIsland(selector));
        if (!selectors.length) continue;
        const decls = [];
        for (const [prop, value] of node.decls) {
          if (prop.startsWith('--')) {
            if (colourVars.has(prop)) decls.push([prop, keep ? value : convertValue(value, where, true)]);
          } else if (FAMILY.test(prop.toLowerCase())) decls.push([prop, keep ? value : convertValue(value, where)]);
        }
        if (!decls.length) continue;
        const isRoot = (selector) => /^(:root|html)(?![\w-])/.test(selector);
        if (selectors.some(isRoot)) node.decls.forEach(([prop, value]) => colourVars.has(prop) && rootVars.push([prop, value]));
        out.push(
          serialise(
            selectors.map((selector) => (isRoot(selector) ? selector.replace(/^(:root|html)/, DARK) : DARK + ' ' + outside(selector))).join(','),
            decls,
          ),
        );
      }
    }
    return out;
  };
  const handWritten = (nodes) => {
    const out = [];
    for (const node of nodes) {
      if (node.type === 'group') {
        if (isPrint(node.prelude)) continue;
        const inner = handWritten(node.children);
        if (inner.length) out.push(node.prelude + '{\n' + inner.join('\n') + '\n}');
      } else if (node.type === 'rule' && isDarkRule(node.selector))
        out.push(
          serialise(
            node.selector.replace(/\[data-theme=["']?dark["']?\]/g, (m) => m + BOOST),
            node.decls.filter(([prop]) => prop !== KEEP),
          ),
        );
    }
    return out;
  };

  const parts = ['/* Made by tools/build-dark.mjs from the light stylesheets. Do not edit this file: change the light colours, or the html[data-theme="dark"] rules next to them, then run node tools/build-offline.mjs. */', '@media screen{'];
  for (const sheet of sheets) parts.push('/* ' + sheet.file + ' */', ...twins(sheet.nodes, sheet.file));
  if (rootVars.length) parts.push('/* light colours inside the parts that do not change */', serialise(DARK + ' ' + LIT, rootVars));
  parts.push('/* hand-written dark rules, copied from the stylesheets */');
  for (const sheet of sheets) parts.push(...handWritten(sheet.nodes));
  parts.push('}', '');
  return { css: parts.join('\n'), notes, files };
}

const args = process.argv.slice(2);
if (args[0] === '--color') {
  console.log(args.slice(1).map((value) => value + ' -> ' + convertValue(value, 'the command line')).join('\n'));
} else {
  const { css, notes, files } = build();
  writeFileSync(join(dist, 'dark.css'), css);
  notes.forEach((note) => console.log('note: ' + note));
  console.log('dark.css updated from ' + files.join(', ') + ' (' + Math.round(css.length / 1024) + ' KB)');
}
