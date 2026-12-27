'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface WaterTabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  active: boolean;
  onSelect: () => void;
  className?: string;
}

interface WaterTabBarProps<T extends string> {
  items: WaterTabItem<T>[];
  groupClassName?: string;
  innerClassName?: string;
  paddingPx?: number;
  ariaLabel?: string;
  glideDurationMs?: number;
}

export default function WaterTabBar<T extends string>({
  items,
  groupClassName = '',
  innerClassName = 'flex items-center gap-1',
  paddingPx = 4,
  ariaLabel,
  glideDurationMs = 920,
}: WaterTabBarProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevLeftRef = useRef<number | null>(null);
  const moveTimerRef = useRef<number | null>(null);

  const [glider, setGlider] = useState<{
    left: number;
    width: number;
    fromLeft: number;
    ready: boolean;
  }>({
    left: 0,
    width: 0,
    fromLeft: 0,
    ready: false,
  });
  const [moving, setMoving] = useState(false);

  const activeKey = items.find((i) => i.active)?.id ?? '';

  const syncGlider = useCallback(() => {
    const container = containerRef.current;
    const activeBtn = activeKey ? btnRefs.current[activeKey] : null;
    if (!container || !activeBtn) return;

    const targetLeft = activeBtn.offsetLeft;
    const targetWidth = activeBtn.offsetWidth;
    const fromLeft = prevLeftRef.current ?? targetLeft;
    const changed = prevLeftRef.current !== null && Math.abs(prevLeftRef.current - targetLeft) > 1;

    prevLeftRef.current = targetLeft;

    setGlider({
      left: targetLeft,
      width: targetWidth,
      fromLeft,
      ready: true,
    });

    if (changed) {
      setMoving(false);
      if (moveTimerRef.current) window.clearTimeout(moveTimerRef.current);
      requestAnimationFrame(() => {
        setMoving(true);
        moveTimerRef.current = window.setTimeout(() => {
          setMoving(false);
        }, glideDurationMs);
      });
    }
  }, [activeKey, glideDurationMs]);

  useLayoutEffect(() => {
    syncGlider();
  }, [syncGlider, items]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ro = new ResizeObserver(() => {
      syncGlider();
    });
    ro.observe(container);
    window.addEventListener('resize', syncGlider);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncGlider);
      if (moveTimerRef.current) window.clearTimeout(moveTimerRef.current);
    };
  }, [syncGlider]);

  return (
    <div
      ref={containerRef}
      role={ariaLabel ? 'tablist' : undefined}
      aria-label={ariaLabel}
      className={`water-tab-group ${groupClassName}`}
      style={
        {
          '--water-pad': `${paddingPx}px`,
          '--water-from': `${glider.fromLeft}px`,
          '--water-to': `${glider.left}px`,
          '--water-width': `${glider.width}px`,
        } as React.CSSProperties
      }
    >
      {glider.ready && glider.width > 0 && (
        <span
          aria-hidden="true"
          className={`water-pill-glider ${moving ? 'is-moving' : ''}`}
        />
      )}
      <div className={innerClassName}>
        {items.map((item) => (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role={ariaLabel ? 'tab' : undefined}
            aria-selected={ariaLabel ? item.active : undefined}
            data-active={item.active ? 'true' : 'false'}
            onClick={item.onSelect}
            className={`water-tab-btn ${item.className ?? ''}`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
