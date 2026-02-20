import { ActionFunctionArgs } from "react-router";
import prisma from "../db.server";

// Simple in-memory rate limiting (resets on server restart)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30; // Max 30 requests
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // Per minute

function isRateLimited(identifier: string): boolean {
    const now = Date.now();
    const entry = rateLimitMap.get(identifier);

    if (!entry || now > entry.resetAt) {
        rateLimitMap.set(identifier, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
        return false;
    }

    if (entry.count >= RATE_LIMIT_MAX) {
        return true;
    }

    entry.count++;
    return false;
}

// Public Analytics Endpoint (Hit from Checkout UI / Public)
export const action = async ({ request }: ActionFunctionArgs) => {
    // CORS Headers
    const corsHeaders = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
    };

    // 1. Handle Preflight
    if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
        // Rate limiting by IP or shopDomain
        const clientIP = request.headers.get("x-forwarded-for") || request.headers.get("cf-connecting-ip") || "unknown";

        const body = await request.json();
        const {
            ruleId,
            shopDomain,
            cartTotal,
            itemCount,
            violationMessage,
            sessionId
        } = body;

        if (!ruleId || !shopDomain) {
            return new Response(JSON.stringify({ error: "Missing ruleId or shopDomain" }), { status: 400, headers: corsHeaders });
        }

        // Rate limit check (by shopDomain + IP combo)
        const rateLimitKey = `${shopDomain}:${clientIP}`;
        if (isRateLimited(rateLimitKey)) {
            return new Response(JSON.stringify({ error: "Rate limit exceeded" }), { status: 429, headers: corsHeaders });
        }

        // Session-based deduplication (optional - skip if same sessionId reported same rule within 5 min)
        if (sessionId) {
            const recentEvent = await prisma.analyticsEvent.findFirst({
                where: {
                    ruleId,
                    sessionId,
                    timestamp: {
                        gte: new Date(Date.now() - 5 * 60 * 1000) // Last 5 minutes
                    }
                }
            });
            if (recentEvent) {
                return new Response(JSON.stringify({ success: true, deduplicated: true }), { status: 200, headers: corsHeaders });
            }
        }

        // 2. Update Hit Counter and Create Event
        const [ruleUpdate] = await prisma.$transaction([
            prisma.rule.update({
                where: { id: ruleId },
                data: {
                    hits: { increment: 1 },
                    lastTriggered: new Date()
                }
            }),
            prisma.analyticsEvent.create({
                data: {
                    ruleId,
                    eventType: "blocked",
                    shopDomain,
                    cartTotal: cartTotal ? parseFloat(cartTotal) : null,
                    itemCount: itemCount ? parseInt(itemCount, 10) : null,
                    violationMessage: violationMessage || null,
                    sessionId: sessionId || null
                }
            })
        ]);

        return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });

    } catch (error) {
        console.error("Public Analytics track error", error);
        return new Response(JSON.stringify({ error: "Failed to track hit" }), { status: 500, headers: corsHeaders });
    }
};

export const loader = async ({ request }: ActionFunctionArgs) => {
    return new Response(null, { status: 404 });
};
