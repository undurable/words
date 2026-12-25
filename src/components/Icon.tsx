/**
 * The sheet's icon set: one 24-unit grid, one stroke, round ends, drawn at
 * 20 px in `currentColor`. Each glyph is kept to a few strokes.
 */
const GLYPHS = {
  about: (
    <>
      <circle cx="12" cy="12" r="8.25" />
      <path d="M9.75 9.5a2.25 2.25 0 1 1 3.1 2.08c-.5.22-.85.7-.85 1.25v.42" />
      <circle cx="12" cy="16.4" r=".6" fill="currentColor" stroke="none" />
    </>
  ),
  duration: (
    <>
      <circle cx="12" cy="13.25" r="7.25" />
      <path d="M12 13.25V9.75M10 3h4" />
    </>
  ),
  /** Forward only. */
  getto: <path d="M6 7l5 5-5 5M13 7l5 5-5 5" />,
  /** A page with an arrow coming in. */
  import: (
    <>
      <path d="M13.5 3.75H7.75a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2V8.5z" />
      <path d="M13.5 3.75V8.5h4.75M12 11.5v5.25M9.75 14.5 12 16.75l2.25-2.25" />
    </>
  ),
  fullscreenEnter: <path d="M4.75 9V4.75H9M15 4.75h4.25V9M19.25 15v4.25H15M9 19.25H4.75V15" />,
  fullscreenExit: <path d="M9 4.75V9H4.75M19.25 9H15V4.75M15 19.25V15h4.25M4.75 15H9v4.25" />,
} as const;

export type IconName = keyof typeof GLYPHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {GLYPHS[name]}
    </svg>
  );
}
