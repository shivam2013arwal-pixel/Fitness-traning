import { useRef } from 'react';

interface Props {
  onTap: () => void;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  'aria-label'?: string;
}

/**
 * Button that fires on pointer-up instead of on the synthesised `click`.
 *
 * On touch screens a click can be dropped after a drag (the browser decides
 * the gesture was a scroll / was cancelled), while pointer events are always
 * delivered. Keyboard and assistive activation still go through `click`.
 */
export function TapButton({ onTap, className, style, children, ...rest }: Props) {
  const armed = useRef(false);
  return (
    <button
      type="button"
      className={className}
      style={style}
      {...rest}
      onPointerDown={() => {
        armed.current = true;
      }}
      onPointerUp={() => {
        if (!armed.current) return;
        armed.current = false;
        onTap();
      }}
      onPointerLeave={() => {
        armed.current = false;
      }}
      onPointerCancel={() => {
        armed.current = false;
      }}
      onClick={(e) => {
        // detail === 0: activated from the keyboard or by assistive tech.
        if (e.detail === 0) onTap();
      }}
    >
      {children}
    </button>
  );
}
