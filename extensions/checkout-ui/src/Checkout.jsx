import '@shopify/ui-extensions/preact';
import {render} from "preact";
import {useEffect, useState} from "preact/hooks";
import {signal, computed, effect} from "@preact/signals";

// Checkout Rules Observer & Validation Extension
// Purpose: Monitor cart changes, validate rules, and report violations

// State signals for reactive updates
const currentRules = signal([]);
const currentSettings = signal({});
const currentLines = signal([]);
const currentCost = signal(null);
const currentBuyerIdentity = signal(null);
const currentShop = signal(null);

// Debouncing state
let lastReportedRuleId = null;
let lastReportTime = 0;
const DEBOUNCE_MS = 2000;

// 1. Export the extension
export default async () => {
  render(<Extension />, document.body)
};

function Extension() {
  const [blockedRule, setBlockedRule] = useState(null);

  // Initialize watchers
  useEffect(() => {
    console.log("[CheckoutUI] Extension loaded - Enhanced with Observer logic");

    // Subscribe to cart lines
    const linesUnsubscribe = shopify.cart.lines.subscribe((lines) => {
      console.log("[CheckoutUI] Cart lines updated:", lines.length);
      currentLines.value = lines;
    });

    // Subscribe to cost
    const costUnsubscribe = shopify.cart.cost.totalAmount.subscribe((amount) => {
      console.log("[CheckoutUI] Cart cost updated");
      currentCost.value = shopify.cart.cost;
    });

    // Subscribe to buyer identity
    const buyerUnsubscribe = shopify.cart.buyerIdentity.subscribe((identity) => {
      console.log("[CheckoutUI] Buyer identity updated");
      currentBuyerIdentity.value = identity;
    });

    // Subscribe to shop data
    if (shopify.shop) {
      currentShop.value = shopify.shop;
    }

    // Subscribe to metafields for rules
    const metafieldsUnsubscribe = shopify.appMetafields.subscribe((metafields) => {
      console.log("[CheckoutUI] Metafields updated:", metafields.length);

      // Parse rules metafield
      const rulesMetafield = metafields.find(
        (m) => m.namespace === "twodollar" && m.key === "rules"
      );

      // Parse settings metafield
      const settingsMetafield = metafields.find(
        (m) => m.namespace === "twodollar" && m.key === "settings"
      );

      if (rulesMetafield?.value) {
        try {
          currentRules.value = JSON.parse(rulesMetafield.value);
          console.log("[CheckoutUI] Rules loaded:", currentRules.value.length);
        } catch (e) {
          console.error("[CheckoutUI] Failed to parse rules:", e);
        }
      }

      if (settingsMetafield?.value) {
        try {
          currentSettings.value = JSON.parse(settingsMetafield.value);
          console.log("[CheckoutUI] Settings loaded");
        } catch (e) {
          console.error("[CheckoutUI] Failed to parse settings:", e);
        }
      }
    });

    // Run validation when any relevant data changes
    effect(() => {
      const rules = currentRules.value;
      const lines = currentLines.value;

      if (!rules || rules.length === 0 || !lines || lines.length === 0) {
        console.log("[CheckoutUI] Skipping validation - missing rules or lines");
        setBlockedRule(null);
        return;
      }

      console.log("[CheckoutUI] Running validation...");

      const context = {
        cost: currentCost.value,
        buyerIdentity: currentBuyerIdentity.value,
        shop: currentShop.value
      };

      const blocked = findBlockedRule(rules, lines, context);

      if (blocked) {
        console.log("[CheckoutUI] Rule violation detected:", blocked.name);
        setBlockedRule(blocked);

        // Report violation with debouncing
        const now = Date.now();
        if (blocked.id !== lastReportedRuleId || (now - lastReportTime) > DEBOUNCE_MS) {
          lastReportedRuleId = blocked.id;
          lastReportTime = now;

          const shopDomain = currentShop.value?.myshopifyDomain;
          if (shopDomain) {
            // Calculate cart details
            let cartTotal = 0;
            let itemCount = 0;

            lines.forEach(line => {
              itemCount += line.quantity || 0;
              if (line.cost?.totalAmount?.amount) {
                cartTotal += parseFloat(line.cost.totalAmount.amount) || 0;
              }
            });

            const cartDetails = {
              cartTotal: cartTotal.toFixed(2),
              itemCount,
              violationMessage: blocked.errorMessage || blocked.name
            };

            reportViolation(blocked.id, shopDomain, currentSettings.value.appUrl, cartDetails);
          }
        }
      } else {
        console.log("[CheckoutUI] No violations detected");
        if (lastReportedRuleId) {
          console.log("[CheckoutUI] Violation cleared");
        }
        lastReportedRuleId = null;
        setBlockedRule(null);
      }
    });

    // Cleanup subscriptions
    return () => {
      linesUnsubscribe();
      costUnsubscribe();
      buyerUnsubscribe();
      metafieldsUnsubscribe();
    };
  }, []);

  // Render violation banner if there's a blocked rule
  if (blockedRule) {
    return (
      <s-banner tone="critical" heading="Validation Error">
        <s-text>
          {blockedRule.errorMessage || `Violation: ${blockedRule.name}`}
        </s-text>
      </s-banner>
    );
  }

  // No violations - render nothing (or a success message if desired)
  return null;
}

// --- Validation Logic (Ported from Observer) ---

function findBlockedRule(rules, cartLines, context) {
  if (!rules || !cartLines) return null;

  let totalQty = 0;
  let totalAmount = 0;

  cartLines.forEach((line) => {
    totalQty += line.quantity;
    if (line.cost?.totalAmount?.amount) {
      totalAmount += parseFloat(line.cost.totalAmount.amount) || 0;
    }
  });

  for (const rule of rules) {
    // Skip inactive rules
    const status = rule.status ? rule.status.toLowerCase() : "";
    if (status && status !== "active" && status !== "testing") {
      continue;
    }

    // Check enforcement settings
    if (rule.enforcement && rule.enforcement.checkout === false) {
      continue;
    }

    // Check conditions (country, currency, customer type, etc.)
    if (!checkConditions(rule, context)) {
      continue;
    }

    let isBlocked = false;

    if (rule.scope === "cart") {
      const value = rule.measurement === "quantity" ? totalQty : totalAmount;
      isBlocked = checkConstraint(rule, value);
    } else if (["product", "variant", "collection"].includes(rule.scope)) {
      const values = calculateItemValues(rule, cartLines, rule.scope);
      const value = rule.measurement === "quantity" ? values.quantity : values.amount;

      if (values.quantity > 0 || rule.constraint === "required") {
        isBlocked = checkConstraint(rule, value);
      }
    } else if (["product_product", "variant_variant", "collection_collection"].includes(rule.scope)) {
      isBlocked = checkCrossItemConstraint(rule, cartLines);
    }

    if (isBlocked) {
      return rule;
    }
  }

  return null;
}

function calculateItemValues(rule, cartLines, scope) {
  let relevantQty = 0;
  let relevantAmount = 0;

  cartLines.forEach(line => {
    if (isTargetMatch(line, rule.targets, scope)) {
      relevantQty += line.quantity;
      if (line.cost?.totalAmount?.amount) {
        relevantAmount += parseFloat(line.cost.totalAmount.amount) || 0;
      }
    }
  });

  return { quantity: relevantQty, amount: relevantAmount };
}

function isTargetMatch(line, targets, scope) {
  const lineVariantId = line.merchandise?.id;
  const lineProductId = line.merchandise?.product?.id;

  const normalize = (id) => id && id.includes('/') ? id.split('/').pop() : id;

  return targets.some(target => {
    const tId = String(target.id);
    const normTId = normalize(tId);

    if (scope.includes("product") && target.type === "product") {
      return normalize(lineProductId) === normTId || lineProductId === tId;
    }
    if (scope.includes("variant") && target.type === "variant") {
      return normalize(lineVariantId) === normTId || lineVariantId === tId;
    }
    return false;
  });
}

function checkCrossItemConstraint(rule, cartLines) {
  const scopeType = rule.scope.split('_')[0];

  let countA = 0;
  let countB = 0;

  const targetsA = rule.targets.filter(t => t.groupId === 1 || !t.groupId);
  const targetsB = rule.targets.filter(t => t.groupId === 2);

  cartLines.forEach(line => {
    if (isTargetMatch(line, targetsA, scopeType)) countA += line.quantity;
    if (isTargetMatch(line, targetsB, scopeType)) countB += line.quantity;
  });

  let failed = false;
  switch (rule.constraint) {
    case 'forbidden':
      if (countA > 0 && countB > 0) failed = true;
      break;
    case 'required':
      if (countA > 0 && countB === 0) failed = true;
      break;
    case 'max':
      if ((countA + countB) > (parseFloat(rule.measurementValue) || 0)) failed = true;
      break;
  }
  return failed;
}

function checkConstraint(rule, value) {
  const threshold = parseFloat(rule.measurementValue) || 0;

  switch (rule.constraint) {
    case "min":
      return value < threshold;
    case "max":
      return value > threshold;
    case "exact":
      return value !== threshold;
    case "range":
      const max = parseFloat(rule.measurementValueMax) || Infinity;
      return value < threshold || value > max;
    case "forbidden":
      return value > 0;
    case "required":
      return value === 0;
    default:
      return false;
  }
}

function checkConditions(rule, context) {
  if (!rule.conditions || rule.conditions.length === 0) return true;
  if (!context) return true;

  for (const condition of rule.conditions) {
    let actualValue = "";

    switch (condition.attribute) {
      case 'Country':
        actualValue = context.buyerIdentity?.countryCode || "";
        break;
      case 'Currency':
        actualValue = context.cost?.totalAmount?.currencyCode || "";
        break;
      case 'Customer Type':
        actualValue = context.buyerIdentity?.customer?.id ? "Member" : "Guest";
        break;
      default:
        continue;
    }

    if (!compareCondition(actualValue, condition.operator, condition.value)) {
      return false;
    }
  }
  return true;
}

function compareCondition(actual, operator, target) {
  const a = (actual || "").toUpperCase();
  const t = (target || "").toUpperCase();

  switch (operator) {
    case 'Equal': return a === t;
    case 'Not Equal': return a !== t;
    case 'In List':
      const list = t.split(',').map(s => s.trim().toUpperCase());
      return list.includes(a);
    case 'Not In List':
      const listNot = t.split(',').map(s => s.trim().toUpperCase());
      return !listNot.includes(a);
    default: return false;
  }
}

// --- Reporting Logic (Ported from Observer) ---

function reportViolation(ruleId, shopDomain, appUrl, cartDetails = {}) {
  let url = `/apps/twodollar-checkout-rules/api/public/analytics`;

  if (appUrl) {
    url = `${appUrl}/api/public/analytics`;
  }

  // Generate session ID for deduplication
  const sessionId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  fetch(url, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ruleId,
      shopDomain,
      cartTotal: cartDetails.cartTotal || null,
      itemCount: cartDetails.itemCount || null,
      violationMessage: cartDetails.violationMessage || null,
      sessionId
    }),
  }).then(() => {
    console.log("[CheckoutUI] Violation reported successfully");
  }).catch((err) => {
    console.error("[CheckoutUI] Failed to report violation:", err);
  });
}
