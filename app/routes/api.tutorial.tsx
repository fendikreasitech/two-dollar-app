import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

function json(data: any, init?: ResponseInit) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  try {
    const progress = await (db as any).tutorialProgress.findUnique({
      where: { shop },
    });

    // Parse completedSteps from JSON string to array
    if (progress && progress.completedSteps) {
      try {
        progress.completedSteps = JSON.parse(progress.completedSteps);
      } catch {
        progress.completedSteps = [];
      }
    }

    return json({ progress });
  } catch (error) {
    console.error("Error loading tutorial progress:", error);
    return json({ progress: null }, { status: 500 });
  }
}

export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;

  try {
    const body = await request.json();
    const { currentStep, completedSteps, completed, dismissed } = body;

    const updates: any = {};
    if (typeof currentStep === 'number') updates.currentStep = currentStep;
    if (Array.isArray(completedSteps)) {
      updates.completedSteps = JSON.stringify(completedSteps);
    }
    if (typeof completed === 'boolean') {
      updates.completed = completed;
      if (completed) {
        updates.completedAt = new Date();
      }
    }
    if (typeof dismissed === 'boolean') {
      updates.dismissed = dismissed;
      if (dismissed) {
        updates.dismissedAt = new Date();
      }
    }

    const progress = await (db as any).tutorialProgress.upsert({
      where: { shop },
      create: {
        shop,
        ...updates,
      },
      update: updates,
    });

    // Parse completedSteps back to array for response
    if (progress.completedSteps) {
      try {
        (progress as any).completedSteps = JSON.parse(progress.completedSteps);
      } catch {
        (progress as any).completedSteps = [];
      }
    }

    return json({ success: true, progress });
  } catch (error) {
    console.error("Error saving tutorial progress:", error);
    return json({ success: false, error: "Failed to save progress" }, { status: 500 });
  }
}
