import React from 'react';

export default function PersonDot({ color, className = '' }) {
  return (
    <span
      className={`person-color-dot ${className}`.trim()}
      style={{ background: color || '#7068d4' }}
      aria-hidden="true"
    />
  );
}
