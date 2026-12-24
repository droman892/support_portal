import { useEffect, useRef, type ReactNode } from 'react';
import { NavigationType, useNavigationType } from 'react-router';

interface Props {
  title: string;
  children?: ReactNode;
}

/** The page's main heading. Moving to a new screen puts focus here, so a screen reader announces it. */
export function PageHeading({ title, children }: Props) {
  const ref = useRef<HTMLHeadingElement>(null);
  const navigation = useNavigationType();

  useEffect(() => {
    document.title = `${title} | Support Portal`;
  }, [title]);

  useEffect(() => {
    // A first load or a browser refresh counts as POP, where moving the focus would be a surprise.
    if (navigation !== NavigationType.Pop) ref.current?.focus();
    // Only when the screen appears, not on later changes to its address, such as a new filter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <header className="page-heading">
      <h1 ref={ref} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </header>
  );
}
