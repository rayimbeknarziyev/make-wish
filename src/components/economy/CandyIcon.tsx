export default function CandyIcon({
  size = 30,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m20 24-15-7 2 13-2 13 16-7M44 24l15-7-2 13 2 13-16-7"
        fill="#d777ac"
        stroke="#f8d49a"
        strokeWidth="2"
      />
      <rect
        x="16"
        y="17"
        width="32"
        height="30"
        rx="12"
        fill="#ba578b"
        stroke="#f6d38b"
        strokeWidth="2"
      />
      <path d="m22 19 14 26m-5-27 12 23" stroke="#fff0bb" strokeWidth="7" />
      <path
        d="m23 24 4-3m11 19 3-3"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="m8 22 4 4m43-3-4 4M9 38l4-4m42 5-4-5"
        stroke="#f6c7db"
        strokeWidth="2"
      />
    </svg>
  )
}
