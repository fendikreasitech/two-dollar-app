import type {
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useLoaderData, useNavigate } from "react-router";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { WelcomeModal } from "../components/Tutorial";
import { useTutorial, TUTORIAL_STEPS } from "../components/Tutorial";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  const rulesCount = await (prisma as any).rule.count({
    where: { shop: session.shop },
  });

  return { rulesCount };
};

export default function Index() {
  const { rulesCount } = useLoaderData<typeof loader>();
  const navigate = useNavigate();

  const { currentStep, completedSteps, isCompleted, isDismissed, startTutorial } =
    useTutorial();

  // Tutorial is in progress: started but not finished
  const tutorialInProgress =
    !isCompleted && !isDismissed && (currentStep > 0 || completedSteps.length > 0);

  // Tutorial not yet started at all
  const tutorialNotStarted =
    !isCompleted && !isDismissed && currentStep === 0 && completedSteps.length === 0;

  // Determine which page to resume on
  const getContinuePath = (step: number): string => {
    if (step <= TUTORIAL_STEPS.HIGHLIGHT_ADD_RULE) return '/app/rules';
    return '/app/rules/new';
  };

  const handleGetStarted = () => {
    startTutorial();
    // Call showOverlay() directly — for rulesCount=0 users, isActive/currentStep are
    // already at their WELCOME values so the WelcomeModal useEffect won't re-fire.
    // The s-modal element is already in the DOM, so we can invoke it immediately.
    setTimeout(() => {
      const modal = document.getElementById('welcome-tutorial-modal');
      if (modal) {
        // @ts-ignore
        modal.showOverlay();
      }
    }, 0);
  };

  const handleContinue = () => {
    navigate(getContinuePath(currentStep));
  };

  return (
    <>
      <WelcomeModal />
      <s-page heading="Dua Dollar — Cart & Checkout Validation">

        {/* Hero / App Description */}
        <s-section heading="What is Dua Dollar?">
          <s-paragraph>
            <strong>Dua Dollar</strong> is a Shopify embedded app that gives merchants full control over what customers can add to their cart and checkout. Create powerful validation rules to enforce purchase limits, minimum quantities, bundle requirements, and more — all without touching a single line of code.
          </s-paragraph>
          <s-paragraph>
            Rules run as <strong>Shopify Functions</strong>, meaning validation happens at the Shopify infrastructure level — fast, reliable, and completely invisible to your theme.
          </s-paragraph>
        </s-section>

        {/* Tutorial section — only shown when user has no rules yet */}
        {rulesCount === 0 && (
          <s-section heading="🚀 Get Started with Validation Rules">
            <s-paragraph>
              You don't have any rules yet. Follow the step-by-step guide to create your first validation rule in minutes.
            </s-paragraph>
            <s-stack direction="inline" gap="base">
              {tutorialInProgress && (
                <s-button variant="primary" onClick={handleContinue}>
                  Continue User Guide
                </s-button>
              )}
              {tutorialNotStarted && (
                <s-button variant="primary" onClick={handleGetStarted}>
                  Get Started
                </s-button>
              )}
            </s-stack>
          </s-section>
        )}

        {/* Key Features */}
        <s-section heading="Key Features">
          <s-stack direction="block" gap="base">
            <s-box>
              <s-paragraph>
                <strong>🛒 Cart Rules</strong> — Set minimum or maximum quantity / amount for the entire cart. Block checkout if cart conditions are not met.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>📦 Product Rules</strong> — Limit how many units of a specific product a customer can buy per order.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>🎨 Variant Rules</strong> — Apply quantity or amount constraints at the product variant level.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>🗂️ Collection Rules</strong> — Control purchases across an entire collection — e.g., max 3 items total from the "Sale" collection.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>🔗 Combination Rules</strong> — Cross-item logic: require products to be bought together (bundles) or prevent incompatible items from being in the same cart.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>🧪 Rule Simulator</strong> — Test any rule against a mock cart before going live. No customer impact during testing.
              </s-paragraph>
            </s-box>
            <s-box>
              <s-paragraph>
                <strong>📊 Analytics Dashboard</strong> — Track how many times each rule was triggered, blocked, or passed. Understand customer behaviour in real time.
              </s-paragraph>
            </s-box>
          </s-stack>
        </s-section>

        {/* How It Works */}
        <s-section heading="How It Works">
          <s-stack direction="block" gap="base">
            <s-paragraph>
              <strong>1. Create a Rule</strong> — Choose the scope (Cart / Product / Variant / Collection / Combination), define the constraint (min/max quantity or amount), and write a custom error message for customers.
            </s-paragraph>
            <s-paragraph>
              <strong>2. Add Conditions (Optional)</strong> — Narrow the rule to specific customer tags, countries, or order totals to create personalised shopping experiences.
            </s-paragraph>
            <s-paragraph>
              <strong>3. Test with Simulator</strong> — Simulate a cart against your rule before activating it to make sure the logic behaves exactly as expected.
            </s-paragraph>
            <s-paragraph>
              <strong>4. Activate</strong> — Flip the rule to <em>Active</em> and it instantly enforces at cart add, cart update, and checkout stages on your live store.
            </s-paragraph>
          </s-stack>
        </s-section>

        {/* Pricing Summary */}
        <s-section heading="Pricing Plans">
          <s-paragraph>
            All plans are <strong>$2 / month per rule scope</strong>, or get everything for <strong>$6 / month</strong> with the Complete Rules plan. New merchants start on a <strong>free 1-month Trial</strong> — no credit card required.
          </s-paragraph>
          <s-stack direction="block">
            <s-paragraph>• <strong>Trial</strong> — Free · Create &amp; test all rule types (activation requires a paid plan)</s-paragraph>
            <s-paragraph>• <strong>Cart Rules</strong> — $2 / mo · Cart-level validation (64 logic combinations)</s-paragraph>
            <s-paragraph>• <strong>Product Rules</strong> — $2 / mo · Product-level validation (48 logic combinations)</s-paragraph>
            <s-paragraph>• <strong>Variant Rules</strong> — $2 / mo · Variant-level validation (48 logic combinations)</s-paragraph>
            <s-paragraph>• <strong>Collection Rules</strong> — $2 / mo · Collection-level validation (48 logic combinations)</s-paragraph>
            <s-paragraph>• <strong>Combination Rules</strong> — $2 / mo · Cross-item / bundle validation</s-paragraph>
            <s-paragraph>• <strong>Complete Rules</strong> — $6 / mo · All scopes including country &amp; currency logic ✅ Recommended</s-paragraph>
          </s-stack>
          <s-stack direction="inline" gap="base">
            <s-button variant="primary" onClick={() => navigate('/app/billing/plan')}>
              View &amp; Upgrade Plans
            </s-button>
          </s-stack>
        </s-section>

        {/* Quick Links */}
        <s-section heading="Quick Links">
          <s-stack direction="inline" gap="base">
            <s-button onClick={() => navigate('/app/rules')}>
              Manage Rules
            </s-button>
            <s-button onClick={() => navigate('/app/dashboard')} variant="secondary">
              View Dashboard
            </s-button>
            <s-button onClick={() => navigate('/app/simulator')} variant="secondary">
              Rule Simulator
            </s-button>
            <s-button onClick={() => navigate('/app/settings')} variant="secondary">
              Settings
            </s-button>
          </s-stack>
        </s-section>

      </s-page>
    </>
  );
}
export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
