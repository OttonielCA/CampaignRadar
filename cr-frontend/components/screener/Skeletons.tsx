export function CategoryCardsSkeleton() {
  return (
    <div className="grid grid-cols-5 gap-3">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className="p-4 rounded border border-terminal-border bg-terminal-surface space-y-3"
        >
          <div className="h-3 w-2/3 rounded skeleton-shimmer" />
          <div className="h-5 w-1/2 rounded skeleton-shimmer" />
          <div className="h-2 w-full rounded skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function CampaignGridSkeleton() {
  return (
    <div className="border border-terminal-border rounded overflow-hidden">
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="bg-terminal-surface2 text-terminal-muted border-b border-terminal-border">
            <th className="px-3 py-2 text-left">Campaign</th>
            <th className="px-3 py-2 text-left">Category</th>
            <th className="px-3 py-2 text-right">$/1K</th>
            <th className="px-3 py-2 text-right">Budget</th>
            <th className="px-3 py-2 text-center">Progress</th>
            <th className="px-3 py-2 text-center">Status</th>
          </tr>
        </thead>
        <tbody>
          {[...Array(8)].map((_, i) => (
            <tr key={i} className="border-b border-terminal-border/50">
              <td className="px-3 py-3">
                <div className="h-3 w-40 rounded skeleton-shimmer" />
              </td>
              <td className="px-3 py-3">
                <div className="h-3 w-20 rounded skeleton-shimmer" />
              </td>
              <td className="px-3 py-3">
                <div className="h-3 w-12 rounded skeleton-shimmer ml-auto" />
              </td>
              <td className="px-3 py-3">
                <div className="h-3 w-16 rounded skeleton-shimmer ml-auto" />
              </td>
              <td className="px-3 py-3">
                <div className="h-3 w-24 rounded skeleton-shimmer mx-auto" />
              </td>
              <td className="px-3 py-3">
                <div className="h-3 w-16 rounded skeleton-shimmer mx-auto" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
