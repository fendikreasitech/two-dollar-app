'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';

// Tutorial steps mapping
export const TUTORIAL_STEPS = {
  WELCOME: 0,
  NAVIGATE_TO_RULES: 1,
  HIGHLIGHT_ADD_RULE: 2,
  RULE_NAME: 3,
  RULE_SCOPE: 4,
  RULE_TARGETS: 5,
  RULE_CONSTRAINT: 6,
  RULE_MEASUREMENT: 7,
  RULE_CONDITIONS: 8,
  RULE_ENFORCEMENT: 9,
  RULE_ERROR_MESSAGE: 10,
  RULE_PREVIEW: 11,
  CREATE_RULE: 12,
  SUCCESS: 13,
} as const;

export type TutorialStep = typeof TUTORIAL_STEPS[keyof typeof TUTORIAL_STEPS];

interface TutorialContextType {
  isActive: boolean;
  isCompleted: boolean;
  currentStep: TutorialStep;
  completedSteps: number[];
  isDismissed: boolean;
  startTutorial: () => void;
  nextStep: () => void;
  previousStep: () => void;
  goToStep: (step: TutorialStep) => void;
  completeTutorial: () => void;
  dismissTutorial: () => void;
  markStepCompleted: (step: TutorialStep) => void;
  isStepCompleted: (step: TutorialStep) => boolean;
  resetTutorial: () => void;
}

const TutorialContext = createContext<TutorialContextType | undefined>(undefined);

interface TutorialProviderProps {
  children: ReactNode;
  shopDomain?: string;
  rulesCount?: number;
  initialStep?: number;
  initialCompleted?: boolean;
  initialDismissed?: boolean;
  initialCompletedSteps?: number[];
}

export function TutorialProvider({
  children,
  shopDomain,
  rulesCount = 0,
  initialStep = 0,
  initialCompleted = false,
  initialDismissed = false,
  initialCompletedSteps = [],
}: TutorialProviderProps) {
  const [currentStep, setCurrentStep] = useState<TutorialStep>(initialStep as TutorialStep);
  const [completedSteps, setCompletedSteps] = useState<number[]>(initialCompletedSteps);
  const [isDismissed, setIsDismissed] = useState<boolean>(initialDismissed);
  const [isCompleted, setIsCompleted] = useState<boolean>(initialCompleted);
  const [isLoading, setIsLoading] = useState(false);
  // Track whether tutorial was ever started in this session (or in a previous session based on persisted data).
  // This allows isActive to stay true when user navigates back to step 0 (WELCOME) during an in-progress tutorial.
  const [tutorialStarted, setTutorialStarted] = useState(
    initialStep > 0 || initialCompletedSteps.length > 0
  );
  const persistTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastPendingUpdateRef = useRef<any>(null);
  const localStorageKeyRef = useRef<string>('tutorial_state');

  // Tutorial is active if:
  // 1. Not dismissed
  // 2. Not completed yet
  // 3. Either: rules count is 0 (new user) OR tutorial is already in progress (currentStep > 0)
  //            OR tutorial was started before and user navigated back to step 0 (tutorialStarted)
  const isActive = !isDismissed && !isCompleted && (rulesCount === 0 || currentStep > 0 || tutorialStarted);

  console.log('[TutorialProvider] State:', { isActive, currentStep, isDismissed, isCompleted, rulesCount });

  // Save state to localStorage immediately (synchronous backup)
  const saveToLocalStorage = useCallback(() => {
    try {
      const state = { currentStep, completedSteps, isDismissed, isCompleted };
      localStorage.setItem(localStorageKeyRef.current, JSON.stringify(state));
      console.log('[TutorialProvider] Saved to localStorage:', state);
    } catch (e) {
      console.error('[TutorialProvider] Failed to save to localStorage:', e);
    }
  }, [currentStep, completedSteps, isDismissed, isCompleted]);

  // Watch for currentStep changes and save to localStorage immediately
  useEffect(() => {
    saveToLocalStorage();
  }, [currentStep, saveToLocalStorage]);

  // Persist state to backend - NO debounce for critical operations
  const persistState = useCallback(
    async (updates: Partial<{
      currentStep: number;
      completedSteps: number[];
      dismissed: boolean;
      completed: boolean;
    }>) => {
      try {
        setIsLoading(true);
        console.log('[TutorialProvider] Starting persist with updates:', updates);
        const response = await fetch('/api/tutorial/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
          // Use keepalive to ensure request completes even during page unload
          keepalive: true,
        });

        if (!response.ok) {
          console.error('[TutorialProvider] Failed to persist state:', response.statusText);
          return false;
        }

        const data = await response.json();
        console.log('[TutorialProvider] State persisted successfully:', data);
        lastPendingUpdateRef.current = null;
        return true;
      } catch (error) {
        console.error('[TutorialProvider] Error persisting state:', error);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // For step changes (critical), persist immediately with minimal debounce
  // For other changes (non-critical), use higher debounce
  const schedulePersist = useCallback(
    (updates: any, isStepChange: boolean = false) => {
      // Store pending update ref for beforeunload handler
      lastPendingUpdateRef.current = updates;

      // Clear existing timer
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }

      // For step changes (nextStep, previousStep), use very short delay (0ms - immediate)
      // For other updates, use longer delay (200ms)
      const delay = isStepChange ? 0 : 200;

      persistTimerRef.current = setTimeout(() => {
        console.log('[TutorialProvider] Executing scheduled persist:', updates);
        persistState(updates);
        persistTimerRef.current = null;
      }, delay);
    },
    [persistState]
  );

  const startTutorial = useCallback(() => {
    setCurrentStep(TUTORIAL_STEPS.WELCOME as TutorialStep);
    setIsDismissed(false);
    setCompletedSteps([]);
    setTutorialStarted(true);
    console.log('[TutorialProvider] Tutorial started');
    schedulePersist({ currentStep: TUTORIAL_STEPS.WELCOME, dismissed: false, completedSteps: [] }, false);
  }, [schedulePersist]);

  const nextStep = useCallback(() => {
    setTutorialStarted(true);
    setCurrentStep((prev) => {
      const nextStepValue = Math.min(prev + 1, TUTORIAL_STEPS.SUCCESS) as TutorialStep;
      console.log('[TutorialProvider] Moving to next step:', nextStepValue);
      // Use isStepChange=true for minimal delay
      schedulePersist({ currentStep: nextStepValue }, true);
      return nextStepValue;
    });
  }, [schedulePersist]);

  const previousStep = useCallback(() => {
    setCurrentStep((prev) => {
      const prevStepValue = Math.max(prev - 1, TUTORIAL_STEPS.WELCOME) as TutorialStep;
      console.log('[TutorialProvider] Moving to previous step:', prevStepValue);
      // Use isStepChange=true for minimal delay
      schedulePersist({ currentStep: prevStepValue }, true);
      return prevStepValue;
    });
  }, [schedulePersist]);

  const goToStep = useCallback(
    (step: TutorialStep) => {
      setCurrentStep(step);
      console.log('[TutorialProvider] Going to step:', step);
      schedulePersist({ currentStep: step }, true);
    },
    [schedulePersist]
  );

  const completeTutorial = useCallback(() => {
    setCurrentStep(TUTORIAL_STEPS.SUCCESS as TutorialStep);
    setIsCompleted(true);
    console.log('[TutorialProvider] Tutorial completed');
    schedulePersist({ currentStep: TUTORIAL_STEPS.SUCCESS, completed: true }, true);
  }, [schedulePersist]);

  const dismissTutorial = useCallback(() => {
    setIsDismissed(true);
    console.log('[TutorialProvider] Tutorial dismissed');
    schedulePersist({ dismissed: true }, false);
  }, [schedulePersist]);

  const markStepCompleted = useCallback(
    (step: TutorialStep) => {
      setCompletedSteps((prev) => {
        if (!prev.includes(step)) {
          const updated = [...prev, step];
          console.log('[TutorialProvider] Step completed:', step, 'All:', updated);
          schedulePersist({ completedSteps: updated }, false);
          return updated;
        }
        return prev;
      });
    },
    [schedulePersist]
  );

  const isStepCompleted = useCallback((step: TutorialStep) => {
    return completedSteps.includes(step);
  }, [completedSteps]);

  const resetTutorial = useCallback(() => {
    setCurrentStep(TUTORIAL_STEPS.WELCOME as TutorialStep);
    setCompletedSteps([]);
    setIsDismissed(false);
    console.log('[TutorialProvider] Tutorial reset');
    schedulePersist({
      currentStep: TUTORIAL_STEPS.WELCOME,
      completedSteps: [],
      dismissed: false,
    }, true);
  }, [schedulePersist]);

  // Cleanup timer on unmount and handle page unload
  useEffect(() => {
    // Flush pending updates immediately before page unload
    const handleBeforeUnload = () => {
      console.log('[TutorialProvider] beforeunload event triggered');

      // If there's a pending persist timer, execute it immediately
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }

      // If there's a pending update, persist it immediately (synchronously if possible)
      if (lastPendingUpdateRef.current) {
        console.log('[TutorialProvider] Flushing pending updates on page unload:', lastPendingUpdateRef.current);
        // Use navigator.sendBeacon for reliable delivery during unload
        try {
          navigator.sendBeacon('/api/tutorial/progress', JSON.stringify(lastPendingUpdateRef.current));
        } catch (e) {
          console.error('[TutorialProvider] Failed to send beacon:', e);
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

  const value: TutorialContextType = {
    isActive,
    isCompleted,
    currentStep,
    completedSteps,
    isDismissed,
    startTutorial,
    nextStep,
    previousStep,
    goToStep,
    completeTutorial,
    dismissTutorial,
    markStepCompleted,
    isStepCompleted,
    resetTutorial,
  };

  return (
    <TutorialContext.Provider value={value}>
      {children}
    </TutorialContext.Provider>
  );
}

export function useTutorial() {
  const context = useContext(TutorialContext);
  if (context === undefined) {
    throw new Error('useTutorial must be used within a TutorialProvider');
  }
  return context;
}
