/**
 * AI Service with Provider Abstraction
 * Supports OpenAI GPT and Google Gemini for rule suggestions and refinements
 */

import OpenAI from "openai";
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";

// Types for AI Rule Suggestions
export interface RuleSuggestion {
  name: string;
  description: string;
  scope: string;
  constraint: string;
  measurement: string;
  measurementValue?: number;
  measurementValueMax?: number;
  enforcement: {
    addToCart: boolean;
    cartUpdate: boolean;
    checkout: boolean;
    payment: boolean;
  };
  errorMessageEn: string;
  errorMessageId?: string;
  reasoning: string; // AI's explanation for why this rule is suggested
}

export interface RuleRefinement {
  field: string;
  currentValue: any;
  suggestedValue: any;
  reasoning: string;
}

export interface ExistingRule {
  id: string;
  name: string;
  description?: string;
  scope: string;
  constraint: string;
  measurement: string;
  measurementValue?: number;
  measurementValueMax?: number;
  status: string;
  hits: number;
  lastTriggered?: Date;
  errorMessageEn: string;
}

export interface AIContext {
  existingRules: ExistingRule[];
  shopType?: string; // e.g., "fashion", "electronics", "food"
  commonIssues?: string[]; // User-reported issues
  analyticsInsights?: {
    totalValidations: number;
    topTriggeredRules: { name: string; hits: number }[];
    recentBlockedCarts?: number;
  };
}

export interface AIProvider {
  name: string;
  suggestRules(context: AIContext): Promise<RuleSuggestion[]>;
  refineRule(rule: ExistingRule, context: AIContext): Promise<{ refinements: RuleRefinement[]; summary: string }>;
}

/**
 * Shared helper to build the context prompt for AI
 */
function buildContextPrompt(context: AIContext): string {
  let prompt = "";

  if (context.shopType) {
    prompt += `Shop Type: ${context.shopType}\n`;
  }

  if (context.existingRules.length > 0) {
    prompt += `\nExisting Rules (${context.existingRules.length}):\n`;
    context.existingRules.forEach((rule, i) => {
      prompt += `${i + 1}. "${rule.name}" - ${rule.scope}/${rule.constraint}/${rule.measurement}`;
      if (rule.measurementValue) prompt += ` (value: ${rule.measurementValue})`;
      prompt += ` [${rule.status}, ${rule.hits} hits]\n`;
    });
  } else {
    prompt += "\nNo existing rules configured yet.\n";
  }

  if (context.analyticsInsights) {
    prompt += `\nAnalytics:\n`;
    prompt += `- Total validations: ${context.analyticsInsights.totalValidations}\n`;
    if (context.analyticsInsights.topTriggeredRules?.length > 0) {
      prompt += `- Top triggered rules: ${context.analyticsInsights.topTriggeredRules.map(r => `${r.name}(${r.hits})`).join(", ")}\n`;
    }
  }

  if (context.commonIssues?.length) {
    prompt += `\nReported Issues:\n`;
    context.commonIssues.forEach(issue => {
      prompt += `- ${issue}\n`;
    });
  }

  return prompt;
}

// Shared prompt templates
const SYSTEM_PROMPT = `You are an expert e-commerce rule configuration assistant for a Shopify cart validation app called "Dua Dollar".

Your role is to:
1. Suggest new validation rules to protect merchants from problematic orders
2. Refine existing rules to be more effective
3. Identify potential issues in cart/checkout flows

Available Rule Configuration Options:

SCOPES (what to validate):
- cart: Entire shopping cart
- product: Specific products
- variant: Specific product variants
- collection: Product collections
- product_product: Cross-product rules (e.g., A cannot be bought with B)
- variant_variant: Cross-variant rules
- collection_collection: Cross-collection rules

CONSTRAINTS (validation type):
- min: Minimum quantity/amount required
- max: Maximum quantity/amount allowed
- exact: Must be exactly this quantity/amount
- range: Must be within min-max range
- forbidden: Item cannot be added
- required: Item must be present
- mutually_exclusive: Items cannot be together (for cross-item scopes)
- required_together: Items must be together (for cross-item scopes)
- max_combined: Maximum combined quantity (for cross-item scopes)

MEASUREMENTS (what to measure):
- quantity: Number of items
- monetary_amount: Price/total value
- item_count: Count of line items
- presence: Whether item exists or not

ENFORCEMENT POINTS (when to validate):
- addToCart: When customer adds item to cart
- cartUpdate: When cart is modified
- checkout: At checkout initiation
- payment: Before payment processing

Always respond in valid JSON format.`;

const SUGGESTION_PROMPT = `Based on the shop context and existing rules, suggest 3-5 new validation rules that would benefit this merchant.

Consider:
1. Common e-commerce fraud patterns (quantity abuse, free shipping manipulation)
2. Inventory protection (limiting high-demand items)
3. Business rules (minimum order values, product restrictions)
4. What's NOT already covered by existing rules

For each suggestion, provide clear reasoning why it would help.

IMPORTANT: Respond with ONLY valid JSON. No markdown, no extra text.
Format: { "suggestions": [...] } where each suggestion has:
- "name": Short descriptive name (string)
- "description": Brief explanation (string)
- "scope": One of: cart, product, variant, collection, product_product, variant_variant, collection_collection (string)
- "constraint": One of: min, max, exact, range, forbidden, required, mutually_exclusive, required_together, max_combined (string)
- "measurement": One of: quantity, monetary_amount, item_count, presence (string)
- "measurementValue": Number or null
- "measurementValueMax": Number or null (only for range constraint)
- "enforcement": Object with addToCart, cartUpdate, checkout, payment (all boolean)
- "errorMessageEn": User-facing error message (string)
- "errorMessageId": Default Local Language error message (string, optional)
- "reasoning": Why this rule is recommended (string)

Return VALID JSON only. Example:
{
  "suggestions": [
    {
      "name": "Max cart value",
      "description": "Limit cart value",
      "scope": "cart",
      "constraint": "max",
      "measurement": "monetary_amount",
      "measurementValue": 5000,
      "measurementValueMax": null,
      "enforcement": {"addToCart": false, "cartUpdate": false, "checkout": true, "payment": false},
      "errorMessageEn": "Cart exceeds limit",
      "errorMessageId": "Keranjang melebihi batas",
      "reasoning": "Prevent high-value fraud"
    }
  ]
}`;

const REFINE_PROMPT = `Analyze the given rule and suggest improvements based on its performance data and configuration.

Consider:
1. Is the measurement value appropriate? (too strict/lenient?)
2. Are the enforcement points optimal?
3. Is the error message clear and helpful?
4. Could the scope/constraint be more effective?
5. Any potential conflicts with other rules?

IMPORTANT: Respond with ONLY valid JSON. No markdown, no extra text.
Format: { "refinements": [...], "summary": "..." } where each refinement has:
- "field": The field to change (string)
- "currentValue": Current setting (any type)
- "suggestedValue": Recommended setting (any type)
- "reasoning": Why this change would help (string)

Also include "summary": Overall rule health assessment (string)

Return VALID JSON only. Example:
{
  "refinements": [
    {
      "field": "measurementValue",
      "currentValue": 100,
      "suggestedValue": 50,
      "reasoning": "Current value too lenient, increase enforcement"
    }
  ],
  "summary": "Rule is well-configured but could be stricter"
}`;
export class OpenAIProvider implements AIProvider {
  name = "openai";
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string = "gpt-4-turbo-preview") {
    this.client = new OpenAI({ apiKey });
    this.model = model;
  }

  async suggestRules(context: AIContext): Promise<RuleSuggestion[]> {
    const userPrompt = buildContextPrompt(context) + "\n\n" + SUGGESTION_PROMPT;

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
      max_tokens: 2000
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("No response from OpenAI");

    const parsed = JSON.parse(content);
    return parsed.suggestions || [];
  }

  async refineRule(rule: ExistingRule, context: AIContext): Promise<{ refinements: RuleRefinement[]; summary: string }> {
    const userPrompt = `
Rule to analyze:
${JSON.stringify(rule, null, 2)}

Shop context:
${buildContextPrompt(context)}

${REFINE_PROMPT}`;

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
      max_tokens: 1500
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error("No response from OpenAI");

    const parsed = JSON.parse(content);
    return {
      refinements: parsed.refinements || [],
      summary: parsed.summary || "No summary available"
    };
  }
}

// Google Gemini Provider Implementation
export class GeminiProvider implements AIProvider {
  name = "gemini";
  private client: GoogleGenerativeAI;
  private model: string;

  constructor(apiKey: string, model: string = "gemini-1.5-flash") {
    this.client = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  async suggestRules(context: AIContext): Promise<RuleSuggestion[]> {
    const model = this.client.getGenerativeModel({
      model: this.model,
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
        maxOutputTokens: 4096,
      }
    });

    const prompt = `${SYSTEM_PROMPT}\n\n${buildContextPrompt(context)}\n\n${SUGGESTION_PROMPT}\n\nIMPORTANT: Ensure JSON is complete and not truncated.`;

    const result = await model.generateContent(prompt);
    const response = result.response;

    // Check if response was blocked
    if (response.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked the request: ${response.promptFeedback.blockReason}`);
    }

    let text;
    try {
      text = response.text();
    } catch (e: any) {
      const finishReason = response.candidates?.[0]?.finishReason;
      throw new Error(`Failed to get text from Gemini. Finish reason: ${finishReason}. Error: ${e.message}`);
    }

    if (!text) throw new Error("No response from Gemini");

    // Clean response: remove markdown blocks, trim whitespace
    text = text.trim();
    // Remove ```json and ``` blocks
    text = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "");
    text = text.trim();

    // Try to fix common JSON issues from Gemini
    try {
      // First try direct parse
      const parsed = JSON.parse(text);
      return parsed.suggestions || [];
    } catch (parseError: any) {
      const finishReason = response.candidates?.[0]?.finishReason;
      console.error(`Gemini Parse Error (Reason: ${finishReason}):`, parseError.message);
      console.error("Raw text (truncated):", text.substring(0, 500));

      // Try to fix single quotes to double quotes if it looks like a quoting issue
      try {
        const fixed = text.replace(/'/g, '"');
        const parsed = JSON.parse(fixed);
        return parsed.suggestions || [];
      } catch (e2: any) {
        throw new Error(`Invalid JSON from Gemini: ${parseError.message} (Finish reason: ${finishReason}). Raw: ${text.substring(0, 250)}...`);
      }
    }
  }

  async refineRule(rule: ExistingRule, context: AIContext): Promise<{ refinements: RuleRefinement[]; summary: string }> {
    const model = this.client.getGenerativeModel({
      model: this.model,
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
        maxOutputTokens: 2048,
      }
    });

    const prompt = `${SYSTEM_PROMPT}

Rule to analyze:
${JSON.stringify(rule, null, 2)}

Shop context:
${buildContextPrompt(context)}

${REFINE_PROMPT}

IMPORTANT: Ensure JSON is complete and not truncated.`;

    const result = await model.generateContent(prompt);
    const response = result.response;

    // Check if response was blocked
    if (response.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked the request: ${response.promptFeedback.blockReason}`);
    }

    let text;
    try {
      text = response.text();
    } catch (e: any) {
      const finishReason = response.candidates?.[0]?.finishReason;
      throw new Error(`Failed to get text from Gemini. Finish reason: ${finishReason}. Error: ${e.message}`);
    }

    if (!text) throw new Error("No response from Gemini");

    // Clean response: remove markdown blocks, trim whitespace
    text = text.trim();
    // Remove ```json and ``` blocks
    text = text.replace(/^```json\s*/i, "").replace(/\s*```$/i, "");
    text = text.trim();

    // Try to fix common JSON issues from Gemini
    try {
      // First try direct parse
      const parsed = JSON.parse(text);
      return {
        refinements: parsed.refinements || [],
        summary: parsed.summary || "No summary available"
      };
    } catch (parseError: any) {
      const finishReason = response.candidates?.[0]?.finishReason;
      console.error(`Gemini Parse Error (Reason: ${finishReason}):`, parseError.message);

      // Try to fix single quotes to double quotes
      try {
        const fixed = text.replace(/'/g, '"');
        const parsed = JSON.parse(fixed);
        return {
          refinements: parsed.refinements || [],
          summary: parsed.summary || "No summary available"
        };
      } catch (e2: any) {
        throw new Error(`Invalid JSON from Gemini: ${parseError.message} (Finish reason: ${finishReason}). Raw: ${text.substring(0, 250)}...`);
      }
    }
  }
}

// Provider Factory
export type AIProviderType = "openai" | "gemini";

export function getAIProvider(provider: AIProviderType = "gemini"): AIProvider {
  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY environment variable is not set");
    }
    const model = process.env.OPENAI_MODEL || "gpt-4-turbo-preview";
    return new OpenAIProvider(apiKey, model);
  } else {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not set");
    }
    const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
    return new GeminiProvider(apiKey, model);
  }
}

// Helper to check if AI is configured
export function isAIConfigured(provider?: AIProviderType): boolean {
  if (provider === "openai") {
    return !!process.env.OPENAI_API_KEY;
  } else if (provider === "gemini") {
    return !!process.env.GEMINI_API_KEY;
  }
  // Check if any provider is configured
  return !!process.env.OPENAI_API_KEY || !!process.env.GEMINI_API_KEY;
}

// Get available providers
export function getAvailableProviders(): AIProviderType[] {
  const available: AIProviderType[] = [];
  if (process.env.OPENAI_API_KEY) available.push("openai");
  if (process.env.GEMINI_API_KEY) available.push("gemini");
  return available;
}

// Get default provider (prefer Gemini for cost efficiency)
export function getDefaultProvider(): AIProviderType | null {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}
