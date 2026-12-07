/** The Leafen mark of the Stitch captures: an open fine-art album and shutter blades. */
export function LeafenMark({
  className,
  pages,
}: {
  className?: string;
  /** The fill of the album pages: the dark panel's on the Login, the paper's in the dashboard. */
  pages: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 11.5L9.5 10.5V23.5C12 24.2 14.5 25.2 16.8 26.8C13.5 25.8 9 25.2 5 25.5V11.5Z"
        fill="#B85D3B"
      />
      <path
        d="M5 11.5L9.5 10.5V23.5C12 24.2 14.5 25.2 16.8 26.8C13.5 25.8 9 25.2 5 25.5V11.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 8.5L13 7.5V22C14.5 22.8 15.8 24 16.8 25.8C14.5 24 11.5 23 8.5 23V8.5Z"
        fill={pages}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M12 5.5C14.2 5.8 16.2 6.8 17.5 8.2V25.2C15.8 23.4 13.8 22.2 12 21.8V5.5Z"
        fill={pages}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <g fill="#B85D3B">
        <path d="M18.6 6.4C22.4 6 25.9 7.4 28.5 10C25.2 9.4 22 9.8 19.2 11.3L18.6 6.4Z" />
        <path d="M29.4 11C31.3 13.6 32.1 16.8 31.5 20C29.4 16 26 13.4 21.8 12.4C24.6 11 27 10.6 29.4 11Z" />
        <path d="M31.1 21.3C29.9 24.7 27.3 27.7 23.7 29.5C24.9 25.3 24.3 21.3 21.9 17.7C25.7 18.3 28.9 19.5 31.1 21.3Z" />
        <path d="M22.5 29.9C18.3 31.3 13.7 30.7 10.3 28.3C14.5 28.7 18.3 27.5 20.9 24.9C22.3 26.5 22.7 28.3 22.5 29.9Z" />
      </g>
    </svg>
  );
}
