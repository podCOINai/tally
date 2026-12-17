/** The split tally: two matching halves of one record. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true">
      <path d="M4 6h9l-2 4 2 4-2 4 2 4-2 2H4z" fill="#F2B134" />
      <path d="M17 6h9v18h-9l2-2-2-4 2-4-2-4 2-4z" fill="#8FC6CA" />
    </svg>
  );
}
