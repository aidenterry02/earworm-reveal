/** The bar at the bottom edge. Only the performer knows that bright means a song is ready. */
export function HomeBar({ armed }: { armed: boolean }) {
  return (
    <div data-hold className="flex w-full justify-center pt-7 pb-[max(env(safe-area-inset-bottom),0.6rem)]">
      <div className={`h-[5px] w-34 rounded-full ${armed ? 'bg-white/90' : 'bg-white/30'}`} />
    </div>
  );
}
