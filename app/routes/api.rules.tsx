import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { syncRulesToMetafield, getShopId, checkSubscription } from "../services/rules.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    // authenticate admin session and derive shop from server-side session
    let admin;
    let shop: string | undefined;
    try {
      const auth = await authenticate.admin(request);
      admin = auth.admin;
      // The admin context shape may not expose `shop` in types; derive from admin.session if available
      shop = (auth as any).shop ?? (admin as any)?.session?.shop;
    } catch (authErr: any) {
      console.warn('Authentication failed for /api/rules', authErr?.message || authErr);
      return new Response(JSON.stringify({ error: 'Unauthenticated' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }

    const body = await request.json();

    // If authenticate.admin did not expose `shop`, try multiple fallbacks (client, admin.session, headers, cookies, referer)
    if (!shop) {
      const bodyShop = (body as any)?.shop;
      const adminSessionShop = (admin as any)?.session?.shop;
      const headerShop = request.headers.get("x-shopify-shop-domain") || request.headers.get("shop");
      // try cookie like `shop=...` or `_shopify_s=...` patterns
      const cookie = request.headers.get("cookie") || "";
      const cookieMatch = cookie.match(/(?:shop=|_shopify_s=)([^;\s]+)/);
      const cookieShop = cookieMatch ? decodeURIComponent(cookieMatch[1]) : undefined;
      // try referer/origin query param
      let refererShop: string | undefined;
      try {
        const ref = request.headers.get("referer") || request.headers.get("origin");
        if (ref) {
          const u = new URL(ref);
          refererShop = u.searchParams.get("shop") ?? undefined;
        }
      } catch (e) {
        /* ignore invalid URL */
      }

      shop = bodyShop ?? adminSessionShop ?? headerShop ?? cookieShop ?? refererShop;

      if (shop) {
        console.warn("Using fallback shop value for /api/rules", { shopSource: shop ? (bodyShop ? 'body' : adminSessionShop ? 'admin.session' : headerShop ? 'header' : cookieShop ? 'cookie' : 'referer') : 'none' });
      } else {
        console.warn("Unable to derive shop for /api/rules", { bodyShop, adminSessionShop, headerShop, cookieShop, refererShop });
      }
    }

    // basic validation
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

    const missing: string[] = [];
    if (!shop) missing.push("shop");
    if (!name) missing.push("name");
    if (!scope) missing.push("scope");
    if (!constraintType) missing.push("constraint");
    if (!measurement) missing.push("measurement");
    if (!errorMessageEn) missing.push("errorMessageEn");

    let createdAsDummy = false;
    if (missing.length > 0) {
      // Allow creation when the only missing field is `shop` by creating a dummy placeholder shop.
      if (missing.length === 1 && missing[0] === 'shop') {
        shop = '__DUMMY_SHOP__';
        createdAsDummy = true;
        console.warn('Creating rule with dummy shop placeholder because shop could not be derived');
      } else {
        return new Response(JSON.stringify({ error: "Missing required fields", missing }), { status: 400, headers: { 'Content-Type': 'application/json' } });
      }
    }

    // CHECK SUBSCRIPTION BEFORE CREATE
    const subCheck = await checkSubscription(admin, scope, status);
    if (!subCheck.allowed) {
      return new Response(JSON.stringify({ error: subCheck.reason }), { status: 403, headers: { 'Content-Type': 'application/json' } });
    }

    // Prisma client's generated types may not be in sync with TS server in some environments;
    // use `any` accessor to avoid type errors while preserving runtime behavior.
    const prismaAny = prisma as any;

    const created = await prismaAny.rule.create({
      data: {
        shop,
        name,
        description,
        status,
        priority,
        scope,
        constraint: constraintType,
        measurement,
        measurementValue: measurementValue !== undefined ? measurementValue : null,
        measurementValueMax: measurementValueMax !== undefined ? measurementValueMax : null,
        enforcementAddToCart: enforcement?.addToCart ?? false,
        enforcementCartUpdate: enforcement?.cartUpdate ?? false,
        enforcementCheckout: enforcement?.checkout ?? false,
        enforcementPayment: enforcement?.payment ?? false,
        errorMessageEn,
        errorMessageId,
        targets: {
          create: Array.isArray(targets)
            ? targets.map((t: any) => ({
              resourceType: t.resourceType,
              resourceId: String(t.resourceId),
              groupId: t.groupId ?? 1
            }))
            : [],
        },
        conditions: {
          create: Array.isArray(conditions)
            ? conditions.map((c: any) => ({ attribute: c.attribute, operator: c.operator, value: String(c.value) }))
            : [],
        },
      },
      include: { targets: true, conditions: true },
    });

    // TRIGGER SYNC
    if (shop && shop !== '__DUMMY_SHOP__') {
      // Run sync in background (fire and forget pattern for speed, or await if critical)
      // Awaiting here to ensure consistency during dev
      await syncRulesToMetafield(admin, shop);
    }

    // Attach a `dummy` flag in the response when we created the rule with the placeholder shop
    return new Response(JSON.stringify({ success: true, rule: created, dummy: createdAsDummy }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err: any) {
    console.error("create rule error", err);
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
};


export const loader = async () => {
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
