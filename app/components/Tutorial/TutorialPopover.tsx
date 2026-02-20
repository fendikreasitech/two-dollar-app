import React from 'react';
import { Button, BlockStack, InlineStack, Text, Box } from '@shopify/polaris';

interface TutorialPopoverProps {
  title: string;
  content: string;
  onNext?: () => void;
  onPrevious?: () => void;
  showNext?: boolean;
  showPrevious?: boolean;
  nextLabel?: string;
  previousLabel?: string;
  stepInfo?: string;
}

export function TutorialPopover({
  title,
  content,
  onNext,
  onPrevious,
  showNext = true,
  showPrevious = true,
  nextLabel = 'Next',
  previousLabel = 'Previous',
  stepInfo,
}: TutorialPopoverProps) {
  const handlePreviousClick = () => {
    console.log('[TutorialPopover] Previous button clicked');
    if (onPrevious) {
      onPrevious();
    }
  };

  const handleNextClick = () => {
    console.log('[TutorialPopover] Next button clicked');
    if (onNext) {
      onNext();
    }
  };

  return (
    <BlockStack gap="400">
      {stepInfo && (
        <Text tone="subdued" as="p">
          {stepInfo}
        </Text>
      )}

      <BlockStack gap="200">
        <Text variant="headingMd" as="h3">
          {title}
        </Text>
        <Text as="p">
          {content}
        </Text>
      </BlockStack>

      <InlineStack gap="200">
        {showPrevious && onPrevious && (
          <Button onClick={handlePreviousClick} variant="secondary">
            {previousLabel}
          </Button>
        )}
        {showNext && onNext && (
          <Button onClick={handleNextClick} variant="primary">
            {nextLabel}
          </Button>
        )}
      </InlineStack>
    </BlockStack>
  );
}
