import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '../useMediaQuery.js';

const FormulaInspectorContext = createContext(null);

function FormulaExpression({ expression }) {
  return (
    <div className="formula-expression" aria-label="Formula">
      {expression.map((token, index) => {
        if (token.type === 'operator') {
          return (
            <span className="formula-operator" key={`operator-${index}`} aria-hidden="true">
              {token.text}
            </span>
          );
        }
        if (token.type === 'result') {
          return (
            <span className="formula-result" key={`result-${index}`}>
              <span className="formula-term-label">{token.label}</span>
              <strong className="formula-term-value">{token.value}</strong>
            </span>
          );
        }
        return (
          <span className="formula-term" key={`term-${index}`}>
            <span className="formula-term-label">{token.label}</span>
            {token.value && <strong className="formula-term-value">{token.value}</strong>}
          </span>
        );
      })}
    </div>
  );
}

function FormulaCard({
  active,
  pinned,
  dragging,
  isMobile,
  cardRef,
  style,
  onClose,
  onDragStart,
}) {
  if (!active) return null;
  const { trace } = active;
  return (
    <div
      className={`formula-card ${pinned ? 'is-pinned' : ''} ${dragging ? 'is-dragging' : ''}`}
      ref={cardRef}
      style={style}
      role="dialog"
      aria-label={`${trace.title} calculation`}
    >
      <div
        className="formula-card-head"
        onPointerDown={pinned && !isMobile ? onDragStart : undefined}
        title={pinned && !isMobile ? 'Drag to move' : undefined}
      >
        {pinned && !isMobile && <span className="formula-card-grip" aria-hidden="true">⠿</span>}
        <div className="formula-card-heading">
          <span className="formula-card-kicker">{pinned ? 'Pinned calculation' : 'Calculation'}</span>
          <strong>{trace.title}</strong>
        </div>
        {pinned && (
          <button
            className="formula-card-close"
            type="button"
            aria-label="Close calculation details"
            onClick={onClose}
          >
            ×
          </button>
        )}
      </div>
      <FormulaExpression expression={trace.expression} />
      {trace.note && <p className="formula-card-note">{trace.note}</p>}
      {trace.details?.map((detail, index) => (
        <section className="formula-detail-section" key={`${detail.heading}-${index}`}>
          <h4>{detail.heading}</h4>
          {detail.rows?.length ? (
            <ul className="formula-detail-list">
              {detail.rows.map((row, rowIndex) => (
                <li key={`${row.label}-${rowIndex}`}>
                  <span className="formula-detail-label">
                    {row.color && (
                      <span
                        className="formula-detail-dot"
                        style={{ backgroundColor: row.color }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="formula-detail-text">
                      <span>{row.label}</span>
                      {row.meta && <small>{row.meta}</small>}
                    </span>
                  </span>
                  <strong>{row.value}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="formula-detail-empty">{detail.emptyText || 'No contributing items.'}</p>
          )}
          {detail.totalLabel && (
            <div className="formula-detail-total">
              <span>{detail.totalLabel}</span>
              <strong>{detail.totalValue}</strong>
            </div>
          )}
        </section>
      ))}
      <p className="formula-card-hint">
        {pinned
          ? isMobile
            ? 'Tap the close button or outside to dismiss.'
            : 'Drag the header to move · Click outside or press Esc to close.'
          : 'Click the number to pin the breakdown.'}
      </p>
    </div>
  );
}

export function FormulaInspectorProvider({ children, resetKey }) {
  const isMobile = useMediaQuery('(max-width: 819px)');
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, visibility: 'hidden' });
  const cardRef = useRef(null);
  const manualPositionRef = useRef(null);
  const dragRef = useRef(null);

  const closePinned = useCallback(() => {
    manualPositionRef.current = null;
    dragRef.current = null;
    setDragging(false);
    setPinned(null);
  }, []);

  useEffect(() => {
    setHovered(null);
    manualPositionRef.current = null;
    dragRef.current = null;
    setDragging(false);
    setPinned(null);
  }, [resetKey]);

  const active = hovered || pinned;
  const activeTrace = active?.trace || null;

  const showHover = useCallback((trace, anchor) => {
    if (!trace || !anchor) return;
    setHovered((current) => (
      current?.trace?.id === trace.id && current?.anchor === anchor
        ? current
        : { trace, anchor }
    ));
  }, []);

  const hideHover = useCallback((id) => {
    setHovered((current) => (
      !current || (id && current.trace?.id !== id) ? current : null
    ));
  }, []);

  const togglePin = useCallback((trace, anchor) => {
    if (!trace || !anchor) return;
    manualPositionRef.current = null;
    dragRef.current = null;
    setDragging(false);
    setPinned((current) => (
      current?.trace?.id === trace.id ? null : { trace, anchor }
    ));
    setHovered(null);
  }, []);

  const handleDragStart = useCallback((event) => {
    if (!pinned || isMobile || event.button !== 0) return;
    if (event.target?.closest?.('button')) return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch (error) {
      // Pointer capture is optional; window-level pointer listeners still move the card.
    }
    setDragging(true);
    event.preventDefault();
  }, [isMobile, pinned]);

  useEffect(() => {
    if (!pinned) return undefined;
    const handlePointerDown = (event) => {
      if (cardRef.current?.contains(event.target)) return;
      if (event.target?.closest?.('[data-formula-id]')) return;
      closePinned();
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closePinned();
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pinned, closePinned]);

  useEffect(() => {
    if (!dragging) return undefined;
    const handlePointerMove = (event) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const card = cardRef.current;
      const rect = card?.getBoundingClientRect();
      const width = rect?.width || drag.width;
      const height = rect?.height || drag.height;
      const margin = 6;
      let left = event.clientX - drag.offsetX;
      let top = event.clientY - drag.offsetY;
      left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
      top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));
      manualPositionRef.current = { left, top };
      setPosition({ left, top, visibility: 'visible' });
    };
    const stopDragging = (event) => {
      const drag = dragRef.current;
      if (!drag) {
        setDragging(false);
        return;
      }
      if (event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [dragging]);

  useEffect(() => {
    if (!activeTrace) return undefined;
    const sourceElements = [];
    const resultElements = [];
    const sourceIds = new Set(activeTrace.sourceIds || []);

    document.querySelectorAll('[data-formula-cell]').forEach((element) => {
      const cellIds = (element.getAttribute('data-formula-cell') || '')
        .split(/\s+/)
        .filter(Boolean);
      if (cellIds.some((cellId) => sourceIds.has(cellId))) {
        element.classList.add('formula-source-highlight');
        sourceElements.push(element);
      }
    });
    document.querySelectorAll('[data-formula-id]').forEach((element) => {
      if (element.getAttribute('data-formula-id') === activeTrace.id) {
        element.classList.add('formula-result-highlight');
        resultElements.push(element);
      }
    });

    return () => {
      for (const element of sourceElements) {
        element.classList.remove('formula-source-highlight');
      }
      for (const element of resultElements) {
        element.classList.remove('formula-result-highlight');
      }
    };
  }, [activeTrace]);

  useLayoutEffect(() => {
    if (!active) {
      setPosition((current) => (
        current.visibility === 'hidden' ? current : { ...current, visibility: 'hidden' }
      ));
      return undefined;
    }
    if (pinned && active === pinned && manualPositionRef.current) {
      const manual = manualPositionRef.current;
      setPosition({ left: manual.left, top: manual.top, visibility: 'visible' });
      return undefined;
    }
    const anchor = active.anchor;
    const updatePosition = () => {
      const card = cardRef.current;
      if (!anchor || !card) return;
      const anchorRect = anchor.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const padding = 10;
      const gap = 8;
      const width = cardRect.width || 320;
      const height = cardRect.height || 180;
      let left = anchorRect.left + anchorRect.width / 2 - width / 2;
      left = Math.max(padding, Math.min(left, window.innerWidth - width - padding));
      let top = anchorRect.bottom + gap;
      if (top + height > window.innerHeight - padding) {
        top = anchorRect.top - height - gap;
      }
      if (top < padding) top = padding;
      setPosition({ left, top, visibility: 'visible' });
    };
    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [active, pinned]);

  const contextValue = useMemo(() => ({
    showHover,
    hideHover,
    togglePin,
    closePinned,
  }), [showHover, hideHover, togglePin, closePinned]);

  return (
    <FormulaInspectorContext.Provider value={contextValue}>
      {children}
      {createPortal(
        <FormulaCard
          active={active}
          pinned={Boolean(pinned) && active === pinned}
          dragging={dragging}
          isMobile={isMobile}
          cardRef={cardRef}
          onClose={closePinned}
          onDragStart={handleDragStart}
          style={{
            left: `${position.left}px`,
            top: `${position.top}px`,
            visibility: position.visibility,
          }}
        />,
        document.body,
      )}
    </FormulaInspectorContext.Provider>
  );
}

export function useFormulaInspector() {
  return useContext(FormulaInspectorContext);
}

export function FormulaTarget({ trace, className = '', children }) {
  const inspector = useFormulaInspector();
  const targetRef = useRef(null);
  if (!inspector || !trace) {
    return <span className={className}>{children}</span>;
  }
  return (
    <span
      ref={targetRef}
      role="button"
      tabIndex={0}
      className={`formula-target ${className}`.trim()}
      data-formula-id={trace.id}
      aria-label={`${trace.title}: ${trace.resultValue}. Show formula breakdown`}
      title={trace.title}
      onMouseEnter={() => inspector.showHover(trace, targetRef.current)}
      onMouseLeave={() => inspector.hideHover(trace.id)}
      onFocus={() => inspector.showHover(trace, targetRef.current)}
      onBlur={() => inspector.hideHover(trace.id)}
      onClick={(event) => {
        event.stopPropagation();
        inspector.togglePin(trace, targetRef.current);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        inspector.togglePin(trace, targetRef.current);
      }}
    >
      {children}
    </span>
  );
}
