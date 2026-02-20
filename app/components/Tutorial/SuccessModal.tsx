import React from 'react';
import { useTutorial } from './TutorialContext';

export function SuccessModal() {
  const { isActive, currentStep, completeTutorial } = useTutorial();
  const TUTORIAL_STEPS = { SUCCESS: 13 };

  if (!isActive || currentStep !== TUTORIAL_STEPS.SUCCESS) {
    return null;
  }

  return (
    <s-modal open onClose={completeTutorial}>
      <s-stack slot="title" direction="block" gap="tight">
        <s-heading>🎉 Congratulations!</s-heading>
      </s-stack>

      <s-stack direction="block" gap="base">
        <s-paragraph>
          You've successfully created your first validation rule! Your rule is now ready to protect your store.
        </s-paragraph>

        <s-banner tone="success">
          <s-stack direction="block" gap="tight">
            <s-text fontWeight="semibold">What's next?</s-text>
            <s-unordered-list>
              <s-list-item>Test your rule in the Simulator</s-list-item>
              <s-list-item>Create more rules for different scenarios</s-list-item>
              <s-list-item>Monitor rule performance in Analytics</s-list-item>
              <s-list-item>Adjust enforcement points as needed</s-list-item>
            </s-unordered-list>
          </s-stack>
        </s-banner>

        <s-paragraph>
          <s-text tone="subdued">
            Need help? Check out our documentation or contact support anytime.
          </s-text>
        </s-paragraph>
      </s-stack>

      <s-stack slot="footer" direction="inline" gap="base" inlineAlignment="end">
        <s-button onClick={completeTutorial} variant="primary">
          Got it, thanks!
        </s-button>
      </s-stack>
    </s-modal>
  );
}
