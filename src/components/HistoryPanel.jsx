import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HISTORY_LIMIT } from '../history.js';

export default function HistoryPanel({
  anchorElement,
  undoEntries,
  redoEntries,
  onJump,
  onClose,
}) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const didInitialFocus = useRef(false);
  const [position, setPosition] = useState(null);
  const totalSteps = undoEntries.length + redoEntries.length;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!position || didInitialFocus.current) return;
    didInitialFocus.current = true;
    panelRef.current?.focus({ preventScroll: true });
  }, [position]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (!anchorElement?.isConnected) {
      setPosition({ top: 16, left: 12 });
      return;
    }
    const anchorBounds = anchorElement.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    let top = anchorBounds.bottom + gap;
    if (top + bounds.height > window.innerHeight - margin) {
      const aboveTop = anchorBounds.top - bounds.height - gap;
      if (aboveTop >= margin) top = aboveTop;
      else top = Math.max(margin, window.innerHeight - margin - bounds.height);
    }
    let left = anchorBounds.right - bounds.width;
    left = Math.min(
      Math.max(margin, left),
      Math.max(margin, window.innerWidth - margin - bounds.width),
    );
    setPosition({ top, left });
  }, [anchorElement, undoEntries.length, redoEntries.length]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (panelRef.current?.contains(event.target)) return;
      if (event.target.closest?.('[data-history-trigger]')) return;
      onCloseRef.current(false);
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current(true);
    }

    function handleResize() {
      onCloseRef.current(false);
    }

    function handleScroll(event) {
      if (panelRef.current?.contains(event.target)) return;
      onCloseRef.current(false);
    }

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  return (
    <section
      className="history-panel"
      id="history-panel"
      ref={panelRef}
      role="dialog"
      aria-label="Undo and redo history"
      tabIndex={-1}
      style={position
        ? { top: `${position.top}px`, left: `${position.left}px` }
        : { visibility: 'hidden' }}
    >
      <div className="history-panel-head">
        <div>
          <div className="history-panel-kicker">HISTORY</div>
          <div className="history-panel-title">Undo &amp; redo</div>
        </div>
        <span className="history-panel-count">
          {totalSteps} {totalSteps === 1 ? 'step' : 'steps'}
        </span>
      </div>

      <div className="history-panel-body">
        {undoEntries.length > 0 && (
          <section className="history-panel-section" aria-labelledby="history-undo-title">
            <h4 id="history-undo-title">
              <span aria-hidden="true">↶</span>
              Undo
            </h4>
            <ul>
              {undoEntries.map((entry) => (
                <li key={`undo-${entry.targetIndex}`}>
                  <button
                    className="history-panel-item"
                    type="button"
                    title={`Undo back to before: ${entry.description}`}
                    onClick={() => onJump(entry.targetIndex)}
                  >
                    <span className="history-panel-item-text">{entry.description}</span>
                    <span className="history-panel-item-arrow" aria-hidden="true">↶</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {redoEntries.length > 0 && (
          <section className="history-panel-section" aria-labelledby="history-redo-title">
            <h4 id="history-redo-title">
              <span aria-hidden="true">↷</span>
              Redo
            </h4>
            <ul>
              {redoEntries.map((entry) => (
                <li key={`redo-${entry.targetIndex}`}>
                  <button
                    className="history-panel-item"
                    type="button"
                    title={`Redo through: ${entry.description}`}
                    onClick={() => onJump(entry.targetIndex)}
                  >
                    <span className="history-panel-item-text">{entry.description}</span>
                    <span className="history-panel-item-arrow" aria-hidden="true">↷</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!undoEntries.length && !redoEntries.length && (
          <p className="history-panel-empty">
            No undo or redo steps yet. Ledger and tab edits will appear here.
          </p>
        )}
      </div>

      <p className="history-panel-note">
        Click an entry to jump there. Saved in this browser (last {HISTORY_LIMIT} steps); cleared by Delete all data.
      </p>
    </section>
  );
}
