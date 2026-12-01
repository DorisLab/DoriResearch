import type { ComponentProps } from 'react';
import './text-button.css';

export function TextButton({
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'>) {
  return <button type={type} className={('reading-text-button ' + className).trim()} {...props} />;
}
