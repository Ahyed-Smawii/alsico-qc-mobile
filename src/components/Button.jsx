import React from 'react';

export function Button({
  variant = 'secondary',
  size = '',
  className = '',
  type = 'button',
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
