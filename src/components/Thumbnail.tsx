import { useState } from 'react';

/** A cover image that leaves a plain tile, not a broken-image icon, when it can't load. */
export function Thumbnail({ src, className }: { src: string; className: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`block shrink-0 overflow-hidden rounded bg-raised ${className}`}>
      {!failed && <img src={src} alt="" onError={() => setFailed(true)} className="size-full object-cover opacity-80" />}
    </span>
  );
}
