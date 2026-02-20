use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Serialize, Clone)]
struct Rule {
    id: String,
    name: String,
    status: String,
    scope: String,
    constraint: String,
    measurement: String,
    #[serde(rename = "measurementValue")]
    measurement_value: Option<f64>,
    #[serde(rename = "measurementValueMax")]
    measurement_value_max: Option<f64>,
    #[serde(rename = "errorMessage")]
    error_message: Option<String>,
    targets: Vec<RuleTarget>,
    #[serde(default)]
    conditions: Vec<RuleCondition>,
    enforcement: Option<RuleEnforcement>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
struct RuleTarget {
    #[serde(rename = "type")]
    target_type: String,
    id: String,
    #[serde(rename = "groupId")]
    group_id: Option<i32>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
struct RuleCondition {
    attribute: String,
    operator: String,
    value: String,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
struct RuleEnforcement {
    #[serde(rename = "addToCart")]
    add_to_cart: Option<bool>,
    checkout: Option<bool>,
    payment: Option<bool>,
}

#[shopify_function]
fn cart_payment_methods_transform_run(
    input: schema::cart_payment_methods_transform_run::CartPaymentMethodsTransformRunInput,
) -> Result<schema::CartPaymentMethodsTransformRunResult> {
    let mut operations = Vec::new();

    // 1. Fetch Rules from Metafield
    let rules_json = match input.shop().metafield() {
        Some(metafield) => metafield.value(),
        None => {
            log!("No rules found in metafield.");
            return Ok(schema::CartPaymentMethodsTransformRunResult { operations });
        }
    };

    // 2. Parse Rules
    let rules: Vec<Rule> = match serde_json::from_str(rules_json) {
        Ok(r) => r,
        Err(e) => {
            log!("Failed to parse rules JSON: {:?}", e);
            return Ok(schema::CartPaymentMethodsTransformRunResult { operations });
        }
    };

    log!("Parsed {} rules for payment customization.", rules.len());

    // 3. Find rules that should hide payment methods
    // Logic: If any rule with enforcement.payment = true is violated, we can restrict payments
    // For simplicity: rules with scope "cart" and measurement "monetary_amount" can restrict

    let cart = input.cart();
    let payment_methods = input.payment_methods();

    // Calculate cart total
    let cart_total: f64 = cart
        .lines()
        .iter()
        .map(|line| {
            line.cost()
                .total_amount()
                .amount()
                .to_string()
                .parse::<f64>()
                .unwrap_or(0.0)
        })
        .sum();

    // Check if any payment-related rules should trigger restrictions
    for rule in rules.iter() {
        // Only process rules with payment enforcement enabled
        if let Some(enforcement) = &rule.enforcement {
            if enforcement.payment != Some(true) {
                continue;
            }
        } else {
            continue;
        }

        // Check conditions
        if !check_conditions(rule, &input) {
            continue;
        }

        // Example payment restriction logic:
        // If cart total is below minimum, hide certain payment methods
        // If cart total exceeds maximum, hide certain payment methods

        if rule.scope == "cart" && rule.measurement == "monetary_amount" {
            let should_restrict = match rule.constraint.as_str() {
                "min" => {
                    if let Some(threshold) = rule.measurement_value {
                        cart_total < threshold
                    } else {
                        false
                    }
                }
                "max" => {
                    if let Some(threshold) = rule.measurement_value {
                        cart_total > threshold
                    } else {
                        false
                    }
                }
                _ => false,
            };

            if should_restrict {
                // Hide payment methods that match certain criteria
                // For now, hide all except manual payment methods for high-value carts
                for payment_method in payment_methods.iter() {
                    let method_name = payment_method.name().to_lowercase();

                    // Example: Hide credit card for high-value orders (>$5000)
                    if rule.constraint == "max" && (method_name.contains("credit") || method_name.contains("card")) {
                        operations.push(schema::Operation::PaymentMethodHide(schema::PaymentMethodHideOperation {
                            payment_method_id: payment_method.id().to_string(),
                            placements: None,
                        }));
                        log!("Hiding payment method: {} due to rule: {}", payment_method.name(), rule.name);
                    }

                    // Example: Hide cash on delivery for low-value orders (<$50)
                    if rule.constraint == "min" && (method_name.contains("cash") || method_name.contains("cod")) {
                        operations.push(schema::Operation::PaymentMethodHide(schema::PaymentMethodHideOperation {
                            payment_method_id: payment_method.id().to_string(),
                            placements: None,
                        }));
                        log!("Hiding payment method: {} due to rule: {}", payment_method.name(), rule.name);
                    }
                }
            }
        }
    }

    Ok(schema::CartPaymentMethodsTransformRunResult { operations })
}

fn check_conditions(rule: &Rule, input: &schema::cart_payment_methods_transform_run::CartPaymentMethodsTransformRunInput) -> bool {
    if rule.conditions.is_empty() {
        return true;
    }

    let cart = input.cart();
    let buyer_identity = cart.buyer_identity();

    for condition in rule.conditions.iter() {
        let actual_value = match condition.attribute.as_str() {
            "Country" => String::new(),
            "Currency" => cart
                .cost()
                .total_amount()
                .currency_code()
                .to_string(),
            "Customer Type" => {
                if buyer_identity
                    .as_ref()
                    .map(|bi| bi.customer().is_some())
                    .unwrap_or(false)
                {
                    "Member".to_string()
                } else {
                    "Guest".to_string()
                }
            }
            _ => return false,
        };

        if !compare_condition(&actual_value, &condition.operator, &condition.value) {
            return false;
        }
    }

    true
}

fn compare_condition(actual: &str, operator: &str, target: &str) -> bool {
    let a = actual.to_uppercase();
    let t = target.to_uppercase();

    match operator {
        "Equal" => a == t,
        "Not Equal" => a != t,
        "In List" => {
            let list: Vec<String> = t.split(',').map(|s| s.trim().to_uppercase()).collect();
            list.contains(&a)
        }
        "Not In List" => {
            let list: Vec<String> = t.split(',').map(|s| s.trim().to_uppercase()).collect();
            !list.contains(&a)
        }
        _ => false,
    }
}
