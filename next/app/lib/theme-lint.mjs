import { submissionMaxBytes, slugPattern } from './theme-format.mjs';
import { THEME_COLOR_ROLES, toCanonicalThemeColor } from './t3-palette.mjs';

const roles = new Set(THEME_COLOR_ROLES);

function lineAt(source, index) {
  return source.slice(0, Math.max(0, index)).split('\n').length;
}

// Where a key first appears, so problems can point at a line.
function lineOfKey(source, key, after = 0) {
  const at = source.indexOf(`"${key}"`, after);
  return at === -1 ? undefined : lineAt(source, at);
}

function parseError(source, error) {
  const message = String(error.message || error);
  const lineCol = /line (\d+) column (\d+)/i.exec(message);
  if (lineCol) return { line: Number(lineCol[1]), column: Number(lineCol[2]) };
  const position = /position (\d+)/i.exec(message);
  if (position) {
    const index = Number(position[1]);
    const before = source.slice(0, index);
    return { line: before.split('\n').length, column: index - before.lastIndexOf('\n') };
  }
  return { line: source.trimEnd().split('\n').length };
}

/**
 * Lints a T3 Code theme or a gallery package (a theme wrapped with author,
 * description and tags). Returns problems with a severity and, when it can,
 * the line they are on.
 */
export function lintThemeJson(source) {
  const problems = [];
  const add = (severity, message, line) => problems.push({ severity, message, line });
  if (!source.trim()) return { problems, value: null, kind: null };

  const bytes = new TextEncoder().encode(source).length;
  if (bytes > submissionMaxBytes) add('error', `The file is ${Math.round(bytes / 1000)} KB. Keep it under 250 KB.`);

  let value;
  try {
    value = JSON.parse(source);
  } catch (error) {
    const { line, column } = parseError(source, error);
    const reason = String(error.message).replace(/^JSON\.parse: /, '').replace(/ in JSON at position \d+.*$/, '').replace(/\s*\(line \d+ column \d+\)$/, '');
    add('error', `Invalid JSON${column ? ` at column ${column}` : ''}: ${reason}.`, line);
    return { problems, value: null, kind: null };
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    add('error', 'The file should be a JSON object.', 1);
    return { problems, value, kind: null };
  }

  const isPackage = value.theme && typeof value.theme === 'object';
  const theme = isPackage ? value.theme : value;
  const themeStart = isPackage ? Math.max(0, source.indexOf('"theme"')) : 0;

  if (isPackage) {
    if (!value.author?.name || !value.author?.github) add('error', 'Add an author with a name and GitHub handle.', lineOfKey(source, 'author'));
    if (typeof value.description !== 'string' || !value.description.trim()) add('error', 'Add a short description.', lineOfKey(source, 'description'));
    else if (value.description.length > 180) add('error', 'Keep the description under 180 characters.', lineOfKey(source, 'description'));
    const tags = value.tags;
    if (!Array.isArray(tags) || tags.length < 1 || tags.length > 5) add('error', 'Add 1–5 tags.', lineOfKey(source, 'tags'));
    else if (new Set(tags.map(tag => String(tag).toLowerCase())).size !== tags.length) add('error', 'Tags must be unique.', lineOfKey(source, 'tags'));
    else if (tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.length > 24)) add('error', 'Each tag needs 1–24 characters.', lineOfKey(source, 'tags'));
  }

  const keyLine = key => lineOfKey(source, key, themeStart);
  if (theme.version !== 1) add('error', 'Set "version": 1.', keyLine('version') ?? 1);
  if (typeof theme.id !== 'string' || !slugPattern.test(theme.id)) add('error', 'Give the theme a lowercase ID like "plum-workspace".', keyLine('id'));
  if (typeof theme.name !== 'string' || !theme.name.trim()) add('error', 'Give the theme a name.', keyLine('name'));
  if (!['dark', 'light'].includes(theme.appearance)) add('error', 'Set "appearance" to "dark" or "light".', keyLine('appearance'));

  for (const key of ['canvas', 'accent']) {
    if (theme[key] === undefined) add('error', `Add a "${key}" color.`);
    else if (!toCanonicalThemeColor(theme[key])) add('error', `"${key}" isn’t a color T3 Code can read.`, keyLine(key));
  }

  const palettes = [['colors', theme.colors], ...Object.entries(theme.variants || {}).map(([mode, palette]) => [`variants.${mode}`, palette])];
  for (const [where, palette] of palettes) {
    if (palette === undefined) continue;
    if (!palette || typeof palette !== 'object' || Array.isArray(palette)) { add('error', `"${where}" should be an object of colors.`, keyLine(where.split('.').pop())); continue; }
    for (const [role, color] of Object.entries(palette)) {
      if (!roles.has(role)) add('warning', `"${role}" in ${where} isn’t a T3 Code color role, so it’s ignored.`, keyLine(role));
      else if (typeof color !== 'string' || /[;{}<>]/.test(color) || !toCanonicalThemeColor(color)) add('error', `"${role}" in ${where} isn’t a valid color.`, keyLine(role));
    }
  }
  if (theme.variants && Object.keys(theme.variants).some(mode => !['dark', 'light'].includes(mode))) add('error', 'Variants can only be "dark" or "light".', keyLine('variants'));
  if (theme.variants?.[theme.appearance]) add('warning', `T3 Code ignores variants.${theme.appearance} for a ${theme.appearance} theme. Put those colors in "colors".`, keyLine(theme.appearance));

  if (theme.css !== undefined && typeof theme.css !== 'string') add('error', '"css" should be a string.', keyLine('css'));
  else if (typeof theme.css === 'string') {
    if (theme.css.length > 100_000) add('error', `The CSS is ${theme.css.length.toLocaleString()} characters. Keep it at or under 100,000.`, keyLine('css'));
    if (/@import|url\((?!\s*["']?(?:data:|#))/i.test(theme.css)) add('error', 'CSS can’t load files. Embed assets as data: URLs.', keyLine('css'));
    if (!/@keyframes|animation|transition/i.test(theme.css)) add('warning', 'No animation found. Plain color-only themes are discouraged.', keyLine('css'));
  } else {
    add('warning', 'No CSS, so nothing moves. Plain color-only themes are discouraged.');
  }

  return { problems, value, kind: isPackage ? 'package' : 'theme' };
}
