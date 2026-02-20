import React, { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useTutorial, TUTORIAL_STEPS } from './TutorialContext';

export function WelcomeModal() {
  const { isActive, currentStep, nextStep } = useTutorial();
  const navigate = useNavigate();

  console.log('[WelcomeModal] Render:', { isActive, currentStep, shouldShow: isActive && currentStep === TUTORIAL_STEPS.WELCOME });

  // Show modal when tutorial becomes active at WELCOME step
  useEffect(() => {
    if (isActive && currentStep === TUTORIAL_STEPS.WELCOME) {
      const timer = setTimeout(() => {
        const modal = document.getElementById('welcome-tutorial-modal');
        if (modal) {
          console.log('[WelcomeModal] Calling showOverlay() on modal element');
          // @ts-ignore - showOverlay is a method on s-modal
          modal.showOverlay();
        } else {
          console.error('[WelcomeModal] Modal element not found!');
        }
      }, 0);

      return () => clearTimeout(timer);
    }
  }, [isActive, currentStep]);

  if (!isActive || currentStep !== TUTORIAL_STEPS.WELCOME) {
    return null;
  }

  console.log('[WelcomeModal] Rendering modal element');

  const handleStart = () => {
    console.log('[WelcomeModal] handleStart called, current step:', currentStep);
    const modal = document.getElementById('welcome-tutorial-modal');
    if (modal) {
      // @ts-ignore - hideOverlay is a method on s-modal
      modal.hideOverlay();
    }
    console.log('[WelcomeModal] Calling nextStep() and navigating to /app/rules');
    nextStep(); // Move to NAVIGATE_TO_RULES step
    navigate('/app/rules');
  };



  return (
    <s-modal id="welcome-tutorial-modal" heading="Welcome to DUA Dollar App! 👋">
      <s-stack slot="title" direction="block">
        <s-heading>Welcome to DUA Dollar App! 👋</s-heading>
      </s-stack>

      <s-stack direction="block" gap="base">
        <s-paragraph>
          Thanks for installing DUA Dollar App! We'll help you create your first validation rule in just a few simple steps.
        </s-paragraph>

        <s-paragraph>
          Validation rules help you control what customers can add to their cart, ensuring compliance with regulations and business policies.
        </s-paragraph>

        <s-banner tone="info">
          <s-stack direction="block">
            <s-text>This tutorial will guide you through:</s-text>
            <s-unordered-list>
              <s-list-item>Creating your first validation rule</s-list-item>
              <s-list-item>Setting up product constraints</s-list-item>
              <s-list-item>Configuring enforcement points</s-list-item>
              <s-list-item>Testing your rule</s-list-item>
            </s-unordered-list>
          </s-stack>
        </s-banner>

        <s-paragraph>
          <s-text tone="neutral">Estimated time: 3-5 minutes</s-text>
        </s-paragraph>
      </s-stack>

      <s-stack slot="footer" direction="inline" gap="base">
        <s-button onClick={handleStart} variant="primary">
          Let's Get Started
        </s-button>
      </s-stack>
    </s-modal>
  );
}
