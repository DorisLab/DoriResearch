import type { ReactNode } from 'react';
import './reading-page.css';

export function ReadingPage({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={'reading-page ' + className}>{children}</div>;
}

export function ReadingHeader({
  title,
  icon,
  children,
  detail,
}: {
  title: string;
  icon: ReactNode;
  children?: ReactNode;
  detail?: boolean;
}) {
  return (
    <header className="reading-header" data-detail={detail || undefined}>
      <h1>
        {icon}
        <span>{title}</span>
      </h1>
      {children}
    </header>
  );
}
