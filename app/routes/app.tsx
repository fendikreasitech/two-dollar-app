import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";
import { AppProvider as PolarisAppProvider } from "@shopify/polaris";
import "@shopify/polaris/build/esm/styles.css";
import translations from "@shopify/polaris/locales/en.json";
import { NavMenu } from "@shopify/app-bridge-react";
import { TutorialProvider } from "../components/Tutorial";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  // Count rules for tutorial logic
  const rulesCount = await prisma.rule.count({
    where: { shop: session.shop }
  });

  // Fetch tutorial progress for new users
  let tutorialProgress = await prisma.tutorialProgress.findUnique({
    where: { shop: session.shop },
  });

  // If no progress exists, create one for new users
  if (!tutorialProgress) {
    tutorialProgress = await prisma.tutorialProgress.create({
      data: {
        shop: session.shop,
        currentStep: 0, // WELCOME step
        completed: false,
        completedSteps: JSON.stringify([]),
        dismissed: false,
      },
    });
  }

  console.log('[app.tsx loader] Tutorial progress from DB:', {
    currentStep: tutorialProgress.currentStep,
    updatedAt: tutorialProgress.updatedAt,
  });

  // eslint-disable-next-line no-undef
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    rulesCount,
    tutorial: {
      currentStep: tutorialProgress.currentStep,
      completed: tutorialProgress.completed,
      completedSteps: tutorialProgress.completedSteps ? JSON.parse(tutorialProgress.completedSteps) : [],
      dismissed: tutorialProgress.dismissed,
    },
  };
};

export default function App() {
  const { apiKey, shop, rulesCount, tutorial } = useLoaderData<typeof loader>();

  return (
    <AppProvider embedded apiKey={apiKey}>
      <PolarisAppProvider i18n={translations}>
        <TutorialProvider
          shopDomain={shop}
          rulesCount={rulesCount}
          initialStep={tutorial.currentStep}
          initialCompleted={tutorial.completed}
          initialDismissed={tutorial.dismissed}
          initialCompletedSteps={tutorial.completedSteps}
        >
          <NavMenu>
            <a href="/app" rel="home">Home</a>
            <a href="/app/dashboard">Dashboard</a>
            <a href="/app/rules">Rules</a>
            <a href="/app/simulator">Simulator</a>
            <a href="/app/analytics">Analytics</a>
            <a href="/app/billing">Billing & Plan</a>
            {/* <a href="/app/billing/plan">Subscription Plan</a>
          <a href="/app/billing/history">Invoice History</a> */}
            <a href="/app/settings">Settings</a>
          </NavMenu>
          <Outlet />
        </TutorialProvider>
      </PolarisAppProvider>
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

// Force rebuild 123
export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
