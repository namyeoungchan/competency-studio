// 서버 쪽 프롬프트 템플릿 렌더러. 형식은 references/prompt-templates.md와 같다:
// {{var}}, {{#list}}…{{field}}…{{/list}}, {{#bool}}…{{/bool}}, {{^bool}}…{{/bool}}, {{>partial}}
// 값 속 < > {{ }}는 전각 문자로 바꿔 태그·템플릿 주입을 막고, 한 번만 렌더링한다.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'prompts');
const cache = new Map();
const load = async name => {
  if (!/^[a-z_][a-z0-9_-]{0,40}$/.test(name)) throw new Error(`템플릿 이름 오류 ${name}`);
  if (!cache.has(name)) cache.set(name, await readFile(path.join(DIR, `${name}.md`), 'utf8'));
  return cache.get(name);
};
export const neutralize = v => String(v ?? '').replace(/</g, '＜').replace(/>/g, '＞').replace(/\{\{/g, '｛｛').replace(/\}\}/g, '｝｝');

function fill(text, ctx) {
  text = text.replace(/\{\{([#^])\s*([\w-]+)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g, (_, op, name, inner) => {
    const v = ctx[name];
    if (op === '^') return !v || (Array.isArray(v) && !v.length) ? fill(inner, ctx) : '';
    if (Array.isArray(v)) return v.map(item => fill(inner, { ...ctx, ...item })).join('');
    return v ? fill(inner, ctx) : '';
  });
  return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, name) => neutralize(ctx[name]));
}
export async function render(name, vars) {
  let text = await load(name);
  for (const m of [...text.matchAll(/\{\{>\s*([\w-]+)\s*\}\}/g)]) text = text.replace(m[0], await load(m[1]));
  return fill(text, vars).replace(/\n{3,}/g, '\n\n').trim();
}
