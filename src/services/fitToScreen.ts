/** The width the screens are drawn for when the browser's own width can't be trusted. */
const PHONE_WIDTH = 400;

/**
 * Keeps the app exactly on the visible screen. A browser set to "Desktop site" ignores the
 * page's phone layout and draws it 980 pixels wide, which pushes the decoy off the edge.
 * An accidental zoom does the same. This lays the app over the part that is really visible.
 */
export function fitToScreen(root: HTMLElement): void {
  const viewport = window.visualViewport;
  if (!viewport || navigator.maxTouchPoints === 0) return;

  let frame = 0;
  const fit = () => {
    const isPhone = screen.height > screen.width * 1.65;
    const tooWide = isPhone && document.documentElement.clientWidth > 500;
    const zoomed = Math.abs(viewport.scale - 1) > 0.02;
    if (!isPhone || (!tooWide && !zoomed)) {
      root.removeAttribute('style');
      return;
    }
    const scale = viewport.width / PHONE_WIDTH;
    Object.assign(root.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${PHONE_WIDTH}px`,
      height: `${viewport.height / scale}px`,
      transformOrigin: '0 0',
      transform: `translate(${viewport.offsetLeft}px, ${viewport.offsetTop}px) scale(${scale})`,
    });
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  fit();
}
