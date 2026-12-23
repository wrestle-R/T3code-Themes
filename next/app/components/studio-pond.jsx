import { useLayoutEffect, useRef } from 'react';
import { startPond } from '../lib/koi';

// Script-disabled frames display canvas fallback content. Put the drawing
// surface behind the frame so the chat, selection and controls stay above it.
export function StudioPond({ frame, parent, agents, appearance, background }) {
  const canvas = useRef(null);
  const pond = useRef(null);

  useLayoutEffect(() => {
    const el = canvas.current;
    const brush = el.getContext('2d');
    const water = frame.querySelector('.demo');
    if (!brush || !water) return;
    const engine = startPond(el, water, brush);
    pond.current = engine;
    frame.documentElement.dataset.livePond = '';
    return () => {
      engine.stop();
      pond.current = null;
      delete frame.documentElement.dataset.livePond;
    };
  }, [frame]);

  useLayoutEffect(() => {
    const [provider, model] = parent.split('|');
    pond.current?.update(provider, model, agents.map(agent => ({
      id: String(agent.id), provider: agent.provider, active: agent.running,
    })));
  }, [parent, agents, frame]);

  useLayoutEffect(() => {
    pond.current?.restart();
  }, [appearance]);

  return <canvas ref={canvas} data-pond-live="" aria-hidden="true"
    className="pointer-events-none absolute bottom-0 right-0" style={{ backgroundColor: background }} />;
}
