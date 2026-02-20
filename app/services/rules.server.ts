import prisma from "../db.server";

// Helper to get Shop ID (needed for ownerId) based on current admin context
export const getShopId = async (admin: any) => {
  const response = await admin.graphql(
    `#graphql
    query {
      shop {
        id
      }
    }`
  );
  const data = await response.json();
  return data.data.shop.id.split('/').pop();
};

// Helper to check subscription limits
export const checkSubscription = async (admin: any, scope: string, status: string) => {
  try {
    const response = await admin.graphql(
      `#graphql
      query {
        app {
          installation {
            activeSubscriptions {
              name
              status
            }
          }
        }
      }`
    );
    const data = await response.json();
    const activeSubs = data.data?.app?.installation?.activeSubscriptions || [];

    // Default to Trial constraints if no active paid sub
    let planName = 'Trial';

    if (process.env.NODE_ENV === 'development') {
      console.log("DEV MODE: Forcing 'Cart Rules' plan for testing.");
      planName = 'Cart Rules';
    } else if (activeSubs.length > 0 && activeSubs[0].status === 'ACTIVE') {
      planName = activeSubs[0].name;
    }

    // 1. Trial / No Plan checks
    if (planName === 'Trial') {
      if (status === 'active') {
        return { allowed: false, reason: "Trial plan cannot activate rules. Please upgrade to a paid plan." };
      }
      return { allowed: true };
    }

    // 2. Specific Plan Scope checks
    if (planName === 'Complete Rules') return { allowed: true };

    const allowedScopes: Record<string, string[]> = {
      'Cart Rules': ['cart'],
      'Product Rules': ['product'],
      'Variant Rules': ['variant'],
      'Collection Rules': ['collection'],
      'Combination Rules': ['product_product', 'variant_variant', 'collection_collection']
    };

    const allowed = allowedScopes[planName];
    if (allowed) {
      if (!allowed.includes(scope)) {
        if (status === 'active' || status === 'testing') {
          return { allowed: false, reason: `Your plan (${planName}) does not support activating '${scope}' rules. Please upgrade or save as Draft.` };
        }
      }
    }

    return { allowed: true };
  } catch (error) {
    console.error("Subscription check failed", error);
    if (status === 'active') return { allowed: false, reason: "Could not verify subscription." };
    return { allowed: true };
  }
};

// Helper to sync active rules to shop metafields
export const syncRulesToMetafield = async (admin: any, shop: string) => {
  try {
    const prismaAny = prisma as any;
    const rules = await prismaAny.rule.findMany({
      where: {
        shop,
        status: { in: ['active', 'testing'] }
      },
      include: { targets: true, conditions: true }
    });

    const simplifiedRules = rules.map((r: any) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      scope: r.scope,
      constraint: r.constraint,
      measurement: r.measurement,
      measurementValue: r.measurementValue,
      measurementValueMax: r.measurementValueMax,
      enforcement: {
        addToCart: r.enforcementAddToCart,
        cartUpdate: r.enforcementCartUpdate,
        checkout: r.enforcementCheckout,
        payment: r.enforcementPayment
      },
      errorMessage: r.errorMessageEn,
      targets: r.targets.map((t: any) => ({ type: t.resourceType, id: t.resourceId, groupId: t.groupId })),
      conditions: r.conditions.map((c: any) => ({ attribute: c.attribute, operator: c.operator, value: c.value }))
    }));

    console.log(`Syncing ${simplifiedRules.length} rules to metafield for ${shop}`);

    const response = await admin.graphql(
      `#graphql
      mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields { id namespace key }
          userErrors { field message }
        }
      }`,
      {
        variables: {
          metafields: [
            {
              namespace: "dua_dollar",
              key: "rules",
              type: "json",
              value: JSON.stringify(simplifiedRules),
              ownerId: `gid://shopify/Shop/${await getShopId(admin)}`
            }
          ]
        }
      }
    );

    const result = await response.json();
    if (result.data?.metafieldsSet?.userErrors?.length > 0) {
      console.error("Metafield sync error:", result.data.metafieldsSet.userErrors);
    } else {
      console.log("Metafield sync success");
    }
  } catch (error) {
    console.error("Failed to sync rules to metafield:", error);
  }
};
