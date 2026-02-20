import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { syncRulesToMetafield } from "../services/rules.server";

// GET - Fetch single rule by ID
export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  try {
    // Ensure admin authenticated
    try {
      await authenticate.admin(request);
    } catch (authErr: any) {
      return new Response(JSON.stringify({ error: 'Unauthenticated' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }

    const id = params.id;
    if (!id) {
      return new Response(JSON.stringify({ error: 'Missing id param' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    const rule = await prisma.rule.findUnique({
      where: { id },
      include: {
        targets: true,
        conditions: true,
      },
    });

    if (!rule) {
      return new Response(JSON.stringify({ error: 'Rule not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ success: true, rule }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err: any) {
    console.error('fetch rule error', err);
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};

export const action = async ({ params, request }: ActionFunctionArgs) => {
  try {
    const id = params.id;
    if (!id) {
      return new Response(JSON.stringify({ error: 'Missing id param' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }

    // Ensure admin authenticated
    let admin;
    try {
      const auth = await authenticate.admin(request);
      admin = auth.admin;
    } catch (authErr: any) {
      return new Response(JSON.stringify({ error: 'Unauthenticated' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }

    // PUT/PATCH - Update rule
    if (request.method === "PUT" || request.method === "PATCH") {
      const body = await request.json();
      const {
        name,
        description,
        status,
        priority,
        scope,
        constraint: constraintType,
        measurement,
        measurementValue,
        measurementValueMax,
        enforcement,
        errorMessageEn,
        errorMessageId,
        targets,
        conditions,
      } = body;

      // Verify record exists
      const existing = await prisma.rule.findUnique({ where: { id } });
      if (!existing) {
        return new Response(JSON.stringify({ error: 'Rule not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }

      try {
        const updated = await prisma.$transaction(async (tx) => {
          // Only update relations if they are explicitly provided in the payload
          if (Array.isArray(targets)) {
            await tx.ruleTarget.deleteMany({ where: { ruleId: id } });
          }
          if (Array.isArray(conditions)) {
            await tx.ruleCondition.deleteMany({ where: { ruleId: id } });
          }

          // Update rule
          const updateData: any = {
            name: name ?? existing.name,
            description: description ?? existing.description,
            status: status ?? existing.status,
            priority: priority ?? existing.priority,
            scope: scope ?? existing.scope,
            constraint: constraintType ?? existing.constraint,
            measurement: measurement ?? existing.measurement,
            measurementValue: measurementValue !== undefined ? measurementValue : existing.measurementValue,
            measurementValueMax: measurementValueMax !== undefined ? measurementValueMax : existing.measurementValueMax,
            enforcementAddToCart: enforcement?.addToCart ?? existing.enforcementAddToCart,
            enforcementCartUpdate: enforcement?.cartUpdate ?? existing.enforcementCartUpdate,
            enforcementCheckout: enforcement?.checkout ?? existing.enforcementCheckout,
            enforcementPayment: enforcement?.payment ?? existing.enforcementPayment,
            errorMessageEn: errorMessageEn ?? existing.errorMessageEn,
            errorMessageId: errorMessageId ?? existing.errorMessageId,
          };

          if (Array.isArray(targets)) {
            updateData.targets = {
              create: targets.map((t: any) => ({ resourceType: t.resourceType, resourceId: String(t.resourceId) }))
            };
          }
          if (Array.isArray(conditions)) {
            updateData.conditions = {
              create: conditions.map((c: any) => ({ attribute: c.attribute, operator: c.operator, value: String(c.value) }))
            };
          }

          return await tx.rule.update({
            where: { id },
            data: updateData,
            include: { targets: true, conditions: true },
          });
        });

        // SYNC TO SHOPIFY
        if (existing.shop) {
          await syncRulesToMetafield(admin, existing.shop);
        }

        return new Response(JSON.stringify({ success: true, rule: updated }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      } catch (e: any) {
        console.error('Update rule failed', e?.message || String(e));
        return new Response(JSON.stringify({ error: 'Failed to update rule', detail: String(e) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }
    }

    // DELETE - Remove rule
    if (request.method === "DELETE") {
      // Verify record exists
      const existing = await prisma.rule.findUnique({ where: { id } });
      if (!existing) {
        return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
      }

      // Delete dependent children first to avoid foreign key constraint errors
      try {
        const deleted = await prisma.$transaction(async (tx) => {
          await tx.ruleCondition.deleteMany({ where: { ruleId: id } });
          await tx.ruleTarget.deleteMany({ where: { ruleId: id } });
          return await tx.rule.delete({ where: { id } });
        });

        // SYNC TO SHOPIFY
        if (existing.shop) {
          await syncRulesToMetafield(admin, existing.shop);
        }

        return new Response(JSON.stringify({ success: true, deletedId: deleted.id }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      } catch (e: any) {
        console.error('Delete rule failed after cleanup', e?.message || String(e));
        return new Response(JSON.stringify({ error: 'Failed to delete rule', detail: String(e) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  } catch (err: any) {
    console.error('api rule action error', err);
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};
