import { ImageResponse } from 'next/og';
import { catalogFile, getCatalog } from '../../../lib/catalog';

const hex = value => (/^#[\da-f]{6}$/i.test(value || '') ? value : null);

/** A generated preview card for themes that don't have a captured screenshot yet. */
export async function GET(request, { params }) {
  const { slug } = await params;
  const entry = (await getCatalog()).find(theme => theme.slug === slug);
  const source = entry && await catalogFile(slug);
  if (!source) return new Response('Not found', { status: 404 });
  const theme = JSON.parse(source);
  const canvas = hex(theme.colors?.canvas) || hex(theme.canvas) || '#101010';
  const accent = hex(theme.colors?.accent) || hex(theme.accent) || '#8fb3ff';
  const ink = hex(theme.colors?.text) || '#f2f2f0';
  const rows = Array.from({ length: 14 }, (_, y) =>
    Array.from({ length: 44 }, (_, x) => ((x * 7 + y * 13) % 11 === 0 ? '+' : (x + y) % 5 === 0 ? '·' : ' ')).join(''));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: canvas, padding: 72, position: 'relative' }}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', color: accent, opacity: 0.35, fontSize: 30, letterSpacing: 6, fontFamily: 'monospace' }}>
          {rows.map((row, i) => <div key={i} style={{ display: 'flex', whiteSpace: 'pre' }}>{row}</div>)}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: ink, opacity: 0.7, fontSize: 26 }}>
          <div style={{ width: 16, height: 16, borderRadius: 999, background: accent }} />
          T3 Code theme
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ color: ink, fontSize: 96, fontWeight: 700, letterSpacing: -3 }}>{entry.name}</div>
          <div style={{ color: ink, opacity: 0.6, fontSize: 30 }}>{'by ' + entry.author}</div>
        </div>
      </div>
    ),
    { width: 1280, height: 800 },
  );
}
