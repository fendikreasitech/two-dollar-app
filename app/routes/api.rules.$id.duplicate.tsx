import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

// POST - Duplicate a rule by ID
export const action = async ({ params, request }: ActionFunctionArgs) => {
  try {
    const id = params.id;
    if (!id) {
      return new Response(
        JSON.stringify({ error: 'Missing id param' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Ensure admin authenticated
    try {
      await authenticate.admin(request);
    } catch (authErr: any) {
      return new Response(
        JSON.stringify({ error: 'Unauthenticated' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Only allow POST method
    if (request.method !== "POST") {
      return new Response(
        JSON.stringify({ error: "Method not allowed" }),
        { status: 405, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Fetch the original rule with all relations
    const originalRule = await prisma.rule.findUnique({
      where: { id },
      include: {
        targets: true,
        conditions: true,
      },
    });

    if (!originalRule) {
      return new Response(
        JSON.stringify({ error: 'Rule not found' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Create the duplicated rule
    try {
      const duplicatedRule = await prisma.rule.create({
        data: {
          shop: originalRule.shop, // Include shop field
          name: `Copy of ${originalRule.name}`,
          description: originalRule.description,
          status: 'draft', // Set to draft by default for safety
          priority: originalRule.priority,
          scope: originalRule.scope,
          constraint: originalRule.constraint,
          measurement: originalRule.measurement,
          measurementValue: originalRule.measurementValue,
          measurementValueMax: originalRule.measurementValueMax,
          enforcementAddToCart: originalRule.enforcementAddToCart,
          enforcementCartUpdate: originalRule.enforcementCartUpdate,
          enforcementCheckout: originalRule.enforcementCheckout,
          enforcementPayment: originalRule.enforcementPayment,
          errorMessageEn: originalRule.errorMessageEn,
          errorMessageId: originalRule.errorMessageId,
          // Duplicate targets
          targets: {
            create: originalRule.targets.map((target: any) => ({
              resourceType: target.resourceType,
              resourceId: target.resourceId,
              groupId: target.groupId ?? 1,
            })),
          },
          // Duplicate conditions
          conditions: {
            create: originalRule.conditions.map((condition) => ({
              attribute: condition.attribute,
              operator: condition.operator,
              value: condition.value,
            })),
          },
        },
        include: {
          targets: true,
          conditions: true,
        },
      });

      return new Response(
        JSON.stringify({
          success: true,
          rule: duplicatedRule,
          message: 'Rule duplicated successfully'
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    } catch (e: any) {
      console.error('Duplicate rule failed', e?.message || String(e));
      return new Response(
        JSON.stringify({
          error: 'Failed to duplicate rule',
          detail: String(e)
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
  } catch (err: any) {
    console.error('api duplicate rule error', err);
    return new Response(
      JSON.stringify({ error: err.message || String(err) }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
