/**
 * API Endpoint: AI Rule Suggestions
 * POST /api/ai/suggestions
 *
 * Generates AI-powered rule suggestions based on existing rules and analytics
 */

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  getAIProvider,
  isAIConfigured,
  getAvailableProviders,
  getDefaultProvider,
  type AIProviderType,
  type AIContext,
  type ExistingRule
} from "../services/ai.server";

// GET: Check AI availability and get available providers
export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    await authenticate.admin(request);

    const available = getAvailableProviders();
    const defaultProvider = getDefaultProvider();

    return new Response(JSON.stringify({
      available: available.length > 0,
      providers: available,
      defaultProvider,
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (error: any) {
    return new Response(JSON.stringify({
      error: "Authentication required",
      available: false
    }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }
};

// POST: Generate rule suggestions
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
    const providerParam = body.provider as AIProviderType | undefined;
    const shopType = body.shopType as string | undefined;
    const commonIssues = body.commonIssues as string[] | undefined;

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

    // Fetch existing rules for context
    const prismaAny = prisma as any;
    const existingRules = await prismaAny.rule.findMany({
      where: { shop },
      orderBy: { hits: 'desc' },
      take: 20 // Limit to top 20 rules for context
    });

    // Build AI context
    const aiContext: AIContext = {
      existingRules: existingRules.map((r: any): ExistingRule => ({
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
      shopType,
      commonIssues,
      analyticsInsights: {
        totalValidations: existingRules.reduce((sum: number, r: any) => sum + r.hits, 0),
        topTriggeredRules: existingRules
          .filter((r: any) => r.hits > 0)
          .slice(0, 5)
          .map((r: any) => ({ name: r.name, hits: r.hits }))
      }
    };

    // Get AI provider and generate suggestions
    const aiProvider = getAIProvider(provider);
    const suggestions = await aiProvider.suggestRules(aiContext);

    return new Response(JSON.stringify({
      success: true,
      provider,
      suggestions,
      context: {
        existingRulesCount: existingRules.length,
        totalValidations: aiContext.analyticsInsights?.totalValidations || 0
      }
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error: any) {
    console.error("AI suggestions error:", error);

    // Handle specific error types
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
      error: "Failed to generate suggestions",
      details: error.message
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
