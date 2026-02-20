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
fn cart_delivery_options_transform_run(
    input: schema::cart_delivery_options_transform_run::CartDeliveryOptionsTransformRunInput,
) -> Result<schema::CartDeliveryOptionsTransformRunResult> {
    let mut operations = Vec::new();

    // 1. Fetch Rules from Metafield
    let rules_json = match input.shop().metafield() {
        Some(metafield) => metafield.value(),
        None => {
            log!("No rules found in metafield.");
            return Ok(schema::CartDeliveryOptionsTransformRunResult { operations });
        }
    };

    // 2. Parse Rules
    let rules: Vec<Rule> = match serde_json::from_str(rules_json) {
        Ok(r) => r,
        Err(e) => {
            log!("Failed to parse rules JSON: {:?}", e);
            return Ok(schema::CartDeliveryOptionsTransformRunResult { operations });
        }
    };

    log!("Parsed {} rules for delivery customization.", rules.len());

    // 3. Find rules that should hide delivery options
    // Logic: Rules can restrict delivery methods based on cart value, product types, etc.

    let cart = input.cart();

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

    // Get all delivery options from all delivery groups
    let mut delivery_options_to_hide: Vec<String> = Vec::new();

    // Check if any delivery-related rules should trigger restrictions
    for rule in rules.iter() {
        // Check conditions first
        if !check_conditions(rule, &input) {
            continue;
        }

        // Example delivery restriction logic:
        // If cart total is below minimum, hide expensive shipping
        // If cart total exceeds maximum, hide free shipping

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
                // Example: Hide free shipping for low-value orders (<$50)
                if rule.constraint == "min" {
                    delivery_options_to_hide.push("free".to_string());
                    delivery_options_to_hide.push("standard".to_string());
                }

                // Example: Hide express shipping for high-value orders (>$5000)
                if rule.constraint == "max" {
                    delivery_options_to_hide.push("express".to_string());
                    delivery_options_to_hide.push("overnight".to_string());
                }
            }
        }
    }

    // Apply hide operations to matching delivery options
    for delivery_group in cart.delivery_groups().iter() {
        for delivery_option in delivery_group.delivery_options().iter() {
            let option_title = delivery_option
                .title()
                .map(|t| t.to_lowercase())
                .unwrap_or_default();
            let option_handle = delivery_option.handle();

            // Check if this delivery option should be hidden
            for hide_pattern in delivery_options_to_hide.iter() {
                if option_title.contains(hide_pattern) || option_handle.contains(hide_pattern) {
                    operations.push(schema::Operation::DeliveryOptionHide(schema::DeliveryOptionHideOperation {
                        delivery_option_handle: option_handle.to_string(),
                    }));
                    log!("Hiding delivery option: {:?} (handle: {})", delivery_option.title(), option_handle);
                }
            }
        }
    }

    Ok(schema::CartDeliveryOptionsTransformRunResult { operations })
}

fn check_conditions(rule: &Rule, input: &schema::cart_delivery_options_transform_run::CartDeliveryOptionsTransformRunInput) -> bool {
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
