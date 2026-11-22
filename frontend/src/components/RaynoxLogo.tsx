/**
 * Logo RaynoxPlanning (docs/conception/maquettes/logo-r.svg), drawn by the owner on paper.
 * `drawing`: the outline traces itself, then fills in, in a loop (wake screen).
 */
export function RaynoxLogo({ size = 96, drawing = false }: { size?: number; drawing?: boolean }) {
  return (
    <svg
      className={drawing ? 'raynox-logo drawing' : 'raynox-logo'}
      viewBox="218 231 820 820"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {/* pathLength="1": the dash lengths below are a fraction of the path, whatever its real length. */}
      <path
        pathLength={1}
        fillRule="evenodd"
        d="M335 420C335 330 410 268 495 268H710A212 227 0 0 1 710 722H508Q492 722 492 740V937A78.5 78.5 0 0 1 335 937ZM722 499A88 88 0 1 0 546 499A88 88 0 1 0 722 499Z"
      />
      <path
        pathLength={1}
        d="M508 743C560 755 600 760 628 766C650 772 665 785 680 805C705 840 740 875 765 912C790 948 772 1015 720 1015H690C665 1015 645 1000 635 980Z"
      />
    </svg>
  );
}
