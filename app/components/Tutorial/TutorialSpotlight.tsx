import React, { useEffect, useRef, useState, useCallback } from 'react';

interface TutorialSpotlightProps {
  active: boolean;
  targetRef?: React.RefObject<HTMLElement>;
  children?: React.ReactNode;
  popoverPosition?: 'top' | 'bottom'; // New prop to control popover position
}

export function TutorialSpotlight({ active, targetRef, children, popoverPosition = 'bottom' }: TutorialSpotlightProps) {
  const [position, setPosition] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [, forceUpdate] = useState(0); // Force re-render trigger

  console.log('[TutorialSpotlight] Render:', { active, hasTargetRef: !!targetRef, hasTargetCurrent: !!targetRef?.current, position });

  // Force re-check when targetRef.current changes
  useEffect(() => {
    if (!active || !targetRef) return;

    // Check if ref.current is available periodically
    const checkRef = setInterval(() => {
      if (targetRef.current) {
        console.log('[TutorialSpotlight] targetRef.current now available via interval check');
        forceUpdate(n => n + 1); // Trigger re-render
        clearInterval(checkRef);
      }
    }, 50);

    const timeout = setTimeout(() => clearInterval(checkRef), 3000);

    return () => {
      clearInterval(checkRef);
      clearTimeout(timeout);
    };
  }, [active, targetRef]);

  useEffect(() => {
    if (!active) {
      setPosition(null);
      return;
    }

    console.log('[TutorialSpotlight] Active, starting position detection...');

    let pollingInterval: NodeJS.Timeout | null = null;
    let pollingTimeout: NodeJS.Timeout | null = null;
    let scrollTimer: NodeJS.Timeout | null = null;

    // Function to check and update position
    const checkAndUpdate = () => {
      console.log('[TutorialSpotlight] checkAndUpdate called, targetRef.current:', targetRef?.current);
      if (targetRef?.current) {
        const rect = targetRef.current.getBoundingClientRect();
        console.log('[TutorialSpotlight] Element rect:', rect);
        // Only update if dimensions are valid (visible)
        if (rect.width > 0 && rect.height > 0) {
            console.log('[TutorialSpotlight] Setting position:', { top: rect.top, left: rect.left, width: rect.width, height: rect.height });
            setPosition({
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            });
            return true; // Found and updated
        } else {
          console.log('[TutorialSpotlight] Element has zero dimensions, skipping');
        }
      } else {
        console.log('[TutorialSpotlight] No targetRef.current available');
      }
      return false; // Not found
    };

    // Standard listeners for resize/scroll
    const handleResizeOrScroll = () => checkAndUpdate();

    // Try immediately
    const initialCheckSuccess = checkAndUpdate();

    if (!initialCheckSuccess) {
      console.log('[TutorialSpotlight] Initial check failed, starting polling...');
      // If not found, poll for it (handling late mounting refs)
      let pollCount = 0;
      pollingInterval = setInterval(() => {
        pollCount++;
        console.log('[TutorialSpotlight] Polling attempt', pollCount);
        if (checkAndUpdate()) {
          console.log('[TutorialSpotlight] Polling succeeded at attempt', pollCount);
          if (pollingInterval) clearInterval(pollingInterval);
          pollingInterval = null;
        }
      }, 100);

      // Stop polling after 5 seconds to avoid memory leaks
      pollingTimeout = setTimeout(() => {
          console.log('[TutorialSpotlight] Polling timeout reached, stopping...');
          if (pollingInterval) clearInterval(pollingInterval);
          pollingInterval = null;
      }, 5000);
    } else {
      console.log('[TutorialSpotlight] Initial check succeeded');
    }

    // Update position after smooth scroll might finish
    scrollTimer = setTimeout(checkAndUpdate, 600);

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);

    // Single cleanup function for all resources
    return () => {
      if (pollingInterval) clearInterval(pollingInterval);
      if (pollingTimeout) clearTimeout(pollingTimeout);
      if (scrollTimer) clearTimeout(scrollTimer);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [active, targetRef]);

  if (!active) {
    return null;
  }

  return (
    <>
      {position && (
        <>
          {/* Overlay - Top */}
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              height: position.top - 8,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              zIndex: 998,
              pointerEvents: 'none',
            }}
          />
          {/* Overlay - Left */}
          <div
            style={{
              position: 'fixed',
              top: position.top - 8,
              left: 0,
              width: position.left - 8,
              height: position.height + 16,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              zIndex: 998,
              pointerEvents: 'none',
            }}
          />
          {/* Overlay - Right */}
          <div
            style={{
              position: 'fixed',
              top: position.top - 8,
              left: position.left + position.width + 8,
              right: 0,
              height: position.height + 16,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              zIndex: 998,
              pointerEvents: 'none',
            }}
          />
          {/* Overlay - Bottom */}
          <div
            style={{
              position: 'fixed',
              top: position.top + position.height + 8,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              zIndex: 998,
              pointerEvents: 'none',
            }}
          />

          {/* Spotlight border with glow */}
          <div
            style={{
              position: 'fixed',
              top: position.top - 8,
              left: position.left - 8,
              width: position.width + 16,
              height: position.height + 16,
              border: '3px solid #4361ee',
              borderRadius: '8px',
              boxShadow: '0 0 0 4px rgba(67, 97, 238, 0.3), 0 0 20px rgba(67, 97, 238, 0.5)',
              zIndex: 999,
              pointerEvents: 'none',
              animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
            }}
          />
          <style>{`
            @keyframes pulse {
              0%, 100% {
                box-shadow: 0 0 0 4px rgba(67, 97, 238, 0.3), 0 0 20px rgba(67, 97, 238, 0.5);
              }
              50% {
                box-shadow: 0 0 0 8px rgba(67, 97, 238, 0.5), 0 0 30px rgba(67, 97, 238, 0.7);
              }
            }
          `}</style>
        </>
      )}

      {/* Popover content */}
      {children && position && (
        <div
          style={{
            position: 'fixed',
            top: popoverPosition === 'top'
              ? position.top - 16 - 200 // Position above with offset (approximate popover height)
              : position.top + position.height + 16, // Position below
            left: Math.max(16, Math.min(position.left, window.innerWidth - 400)),
            maxWidth: '380px',
            zIndex: 1000,
            backgroundColor: 'white',
            borderRadius: '12px',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.2)',
            padding: '16px',
          }}
        >
          {children}
        </div>
      )}
    </>
  );
}
