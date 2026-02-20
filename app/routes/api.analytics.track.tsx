import { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
    try {
        const { admin, session } = await authenticate.admin(request);
        const body = await request.json();
        const { ruleId } = body;

        if (!ruleId) {
            return new Response(JSON.stringify({ error: "Missing ruleId" }), { status: 400 });
        }

        // 1. Update Hit Counter & Create History (Parallel with Webhook fetch)
        const [ruleUpdate, historyEvent] = await prisma.$transaction([
            prisma.rule.update({
                where: { id: ruleId },
                data: {
                    hits: { increment: 1 },
                    lastTriggered: new Date()
                }
            }),
            (prisma as any).analyticsEvent.create({
                data: {
                    ruleId: ruleId
                }
            })
        ]);

        // 2. Dispatch Webhook (Fire & Forget Logic)
        // We fetch the settings first to get the URL
        const settingsQuery = `#graphql
            query {
                shop {
                    name
                    myshopifyDomain
                    metafield(namespace: "dua_dollar", key: "settings") {
                        value
                    }
                }
            }`;

        try {
            const response = await admin.graphql(settingsQuery);
            const data = await response.json();
            const shopData = data.data?.shop;
            const settingsJson = shopData?.metafield?.value;

            if (settingsJson) {
                const settings = JSON.parse(settingsJson);
                if (settings.webhookUrl) {
                    // Prepare Payload
                    const payload = {
                        event: "rule_triggered",
                        timestamp: new Date().toISOString(),
                        shop: shopData.name,
                        shopDomain: shopData.myshopifyDomain,
                        rule: {
                            id: ruleUpdate.id,
                            name: ruleUpdate.name,
                            scope: ruleUpdate.scope,
                            hits_total: ruleUpdate.hits
                        }
                    };

                    // Send Webhook (Don't await strict success, just fire)
                    fetch(settings.webhookUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    }).catch(err => console.error("Webhook dispatch failed:", err));
                }
            }
        } catch (webhookError) {
            console.error("Error fetching settings for webhook:", webhookError);
            // Don't fail the request if webhook fails, analytics is primary
        }

        return new Response(JSON.stringify({ success: true }), { status: 200 });

    } catch (error) {
        console.error("Analytics track error", error);
        return new Response(JSON.stringify({ error: "Failed to track hit" }), { status: 500 });
    }
};
