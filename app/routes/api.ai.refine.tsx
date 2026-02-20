/**
 * API Endpoint: AI Rule Refinement
 * POST /api/ai/refine
 *
 * Analyzes an existing rule and suggests improvements
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  getAIProvider,
  isAIConfigured,
  getDefaultProvider,
  type AIProviderType,
  type AIContext,
  type ExistingRule
} from "../services/ai.server";

// POST: Refine a specific rule
export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    // Authenticate
    const auth = await authenticate.admin(request);
    const shop = (auth as any).session?.shop;

    if (!shop) {
      return new Response(JSON.stringify({ error: "Shop not found" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Parse request body
    const body = await request.json();
    const ruleId = body.ruleId as string;
    const providerParam = body.provider as AIProviderType | undefined;

    if (!ruleId) {
      return new Response(JSON.stringify({ error: "ruleId is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Determine which provider to use
    const provider = providerParam || getDefaultProvider();
    if (!provider) {
      return new Response(JSON.stringify({
        error: "No AI provider configured. Please set OPENAI_API_KEY or GEMINI_API_KEY environment variable."
      }), {
        status: 503,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (!isAIConfigured(provider)) {
      return new Response(JSON.stringify({
        error: `${provider.toUpperCase()} API key not configured`
      }), {
        status: 503,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Fetch the rule to refine
    const prismaAny = prisma as any;
    const rule = await prismaAny.rule.findFirst({
      where: { id: ruleId, shop },
      include: {
        targets: true,
        conditions: true
      }
    });

    if (!rule) {
      return new Response(JSON.stringify({ error: "Rule not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Fetch other rules for context (to detect potential conflicts)
    const otherRules = await prismaAny.rule.findMany({
      where: {
        shop,
        id: { not: ruleId }
      },
      orderBy: { hits: 'desc' },
      take: 15
    });

    // Build the rule object for AI
    const ruleForAI: ExistingRule = {
      id: rule.id,
      name: rule.name,
      description: rule.description,
      scope: rule.scope,
      constraint: rule.constraint,
      measurement: rule.measurement,
      measurementValue: rule.measurementValue,
      measurementValueMax: rule.measurementValueMax,
      status: rule.status,
      hits: rule.hits,
      lastTriggered: rule.lastTriggered,
      errorMessageEn: rule.errorMessageEn
    };

    // Build AI context
    const aiContext: AIContext = {
      existingRules: otherRules.map((r: any): ExistingRule => ({
        id: r.id,
        name: r.name,
        description: r.description,
        scope: r.scope,
        constraint: r.constraint,
        measurement: r.measurement,
        measurementValue: r.measurementValue,
        measurementValueMax: r.measurementValueMax,
        status: r.status,
        hits: r.hits,
        lastTriggered: r.lastTriggered,
        errorMessageEn: r.errorMessageEn
      })),
      analyticsInsights: {
        totalValidations: otherRules.reduce((sum: number, r: any) => sum + r.hits, 0) + rule.hits,
        topTriggeredRules: [...otherRules, rule]
          .filter((r: any) => r.hits > 0)
          .sort((a: any, b: any) => b.hits - a.hits)
          .slice(0, 5)
          .map((r: any) => ({ name: r.name, hits: r.hits }))
      }
    };

    // Get AI provider and generate refinements
    const aiProvider = getAIProvider(provider);
    const result = await aiProvider.refineRule(ruleForAI, aiContext);

    return new Response(JSON.stringify({
      success: true,
      provider,
      rule: {
        id: rule.id,
        name: rule.name,
        hits: rule.hits,
        status: rule.status
      },
      refinements: result.refinements,
      summary: result.summary
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error: any) {
    console.error("AI refine error:", error);

    if (error.message?.includes("API key")) {
      return new Response(JSON.stringify({
        error: "AI provider not configured properly",
        details: error.message
      }), {
        status: 503,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (error.message?.includes("quota") || error.message?.includes("rate limit")) {
      return new Response(JSON.stringify({
        error: "AI service rate limited. Please try again later.",
        details: error.message
      }), {
        status: 429,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({
      error: "Failed to refine rule",
      details: error.message
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};

// GET: Not supported
export const loader = async () => {
  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { "Content-Type": "application/json" }
  });
};
