import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

function json(data: any, init?: ResponseInit) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
}

/**
 * GET: Fetch tutorial progress for current shop
 * POST: Update tutorial progress
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);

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

  return json({
    currentStep: tutorialProgress.currentStep,
    completed: tutorialProgress.completed,
    completedSteps: tutorialProgress.completedSteps ? JSON.parse(tutorialProgress.completedSteps) : [],
    dismissed: tutorialProgress.dismissed,
  });
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);

  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }

  const { currentStep, completedSteps, dismissed, completed } = await request.json();

  const tutorialProgress = await prisma.tutorialProgress.upsert({
    where: { shop: session.shop },
    update: {
      currentStep: currentStep ?? undefined,
      completedSteps: completedSteps ? JSON.stringify(completedSteps) : undefined,
      dismissed: dismissed ?? undefined,
      completed: completed ?? undefined,
      updatedAt: new Date(),
      completedAt: completed ? new Date() : undefined,
    },
    create: {
      shop: session.shop,
      currentStep: currentStep ?? 0,
      completedSteps: completedSteps ? JSON.stringify(completedSteps) : JSON.stringify([]),
      dismissed: dismissed ?? false,
      completed: completed ?? false,
    },
  });

  return json({
    currentStep: tutorialProgress.currentStep,
    completed: tutorialProgress.completed,
    completedSteps: tutorialProgress.completedSteps ? JSON.parse(tutorialProgress.completedSteps) : [],
    dismissed: tutorialProgress.dismissed,
  });
}
