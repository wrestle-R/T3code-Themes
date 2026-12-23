import { useEffect, useRef } from 'react';
import { startPond } from '../lib/koi';

export function StudioPond({ parent, agents }) {
  const canvas = useRef(null);
  const pond = useRef(null);

  useEffect(() => {
    const el = canvas.current;
    const brush = el.getContext('2d');
    if (!brush) return; // Leave the theme's CSS fish in place.
    const engine = startPond(el, el.parentElement, brush);
    pond.current = engine;
    el.dataset.pondLive = '';
    const observer = new MutationObserver(engine.restart);
    observer.observe(el.ownerDocument.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      observer.disconnect();
      engine.stop();
      pond.current = null;
      delete el.dataset.pondLive;
    };
  }, []);

  useEffect(() => {
    const [provider, model] = parent.split('|');
    pond.current?.update(provider, model, agents.map(agent => ({
      id: String(agent.id), provider: agent.provider, active: agent.running,
    })));
  }, [parent, agents]);

  return <canvas ref={canvas} className="studio-pond" aria-hidden="true" />;
}
