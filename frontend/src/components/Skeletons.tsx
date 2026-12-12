export function RowSkeleton({ title = true }: { title?: boolean }) {
  return (
    <div className="py-2" aria-hidden="true">
      {title && <div className="skeleton mx-4 mb-3 h-5 w-40 rounded md:mx-12" />}
      <div className="no-scrollbar flex gap-3 overflow-hidden px-4 py-3 md:px-12">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="skeleton aspect-[2/3] w-[128px] shrink-0 rounded-lg sm:w-[156px] lg:w-[184px]" />
        ))}
      </div>
    </div>
  );
}

export function HeroSkeleton() {
  return <div className="skeleton h-[78vh] min-h-[480px] w-full md:h-[88vh]" aria-hidden="true" />;
}

export function GridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7" aria-hidden="true">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="skeleton aspect-[2/3] rounded-lg" />
      ))}
    </div>
  );
}
