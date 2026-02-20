use super::schema;
use shopify_function::prelude::*;
use shopify_function::Result;
use serde::{Deserialize, Serialize};

type CartLine = schema::cart_validations_generate_run::cart_validations_generate_run_input::cart::Lines;
use schema::cart_validations_generate_run::cart_validations_generate_run_input::cart::lines::Merchandise;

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
}

#[shopify_function]
fn cart_validations_generate_run(
    input: schema::cart_validations_generate_run::CartValidationsGenerateRunInput,
) -> Result<schema::CartValidationsGenerateRunResult> {
    let mut errors = Vec::new();

    // 1. Fetch Rules from Metafield
    let rules_json = match input.shop().metafield() {
        Some(metafield) => metafield.value(),
        None => {
            log!("No rules found in metafield.");
            return Ok(schema::CartValidationsGenerateRunResult {
                operations: vec![],
            });
        }
    };

    // 2. Parse Rules
    let rules: Vec<Rule> = match serde_json::from_str(rules_json) {
        Ok(r) => r,
        Err(e) => {
            log!("Failed to parse rules JSON: {:?}", e);
            return Ok(schema::CartValidationsGenerateRunResult {
                operations: vec![],
            });
        }
    };

    log!("Parsed {} rules.", rules.len());

    // 3. Validate each rule
    for rule in rules.iter() {
        // Check Conditions (Context)
        if !check_conditions(rule, &input) {
            continue;
        }

        // Check Enforcement Config
        if let Some(enforcement) = &rule.enforcement {
            if enforcement.add_to_cart == Some(false) {
                continue;
            }
        }

        // Validate based on scope
        match rule.scope.as_str() {
            "cart" => validate_cart_rule(rule, &input, &mut errors),
            "product" | "variant" | "collection" => validate_item_rule(rule, &input, &mut errors),
            "product_product" | "variant_variant" | "collection_collection" => {
                validate_cross_item_rule(rule, &input, &mut errors)
            }
            _ => {}
        }
    }

    let operation = schema::ValidationAddOperation { errors };
    Ok(schema::CartValidationsGenerateRunResult {
        operations: vec![schema::Operation::ValidationAdd(operation)],
    })
}

fn validate_cart_rule(
    rule: &Rule,
    input: &schema::cart_validations_generate_run::CartValidationsGenerateRunInput,
    errors: &mut Vec<schema::ValidationError>,
) {
    let cart = input.cart();
    let total_quantity: i64 = cart.lines().iter().map(|line| *line.quantity() as i64).sum();

    let total_amount: f64 = cart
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

    match rule.measurement.as_str() {
        "quantity" => check_constraint(rule, total_quantity as f64, "$.cart", errors),
        "monetary_amount" => check_constraint(rule, total_amount, "$.cart", errors),
        _ => {}
    }
}

fn validate_item_rule(
    rule: &Rule,
    input: &schema::cart_validations_generate_run::CartValidationsGenerateRunInput,
    errors: &mut Vec<schema::ValidationError>,
) {
    let cart = input.cart();
    let mut relevant_quantity = 0i64;

    for line in cart.lines().iter() {
        if is_target_match(line, &rule.targets, &rule.scope) {
            relevant_quantity += *line.quantity() as i64;
        }
    }

    if relevant_quantity > 0 || rule.constraint == "required" {
        if rule.measurement == "quantity" {
            check_constraint(rule, relevant_quantity as f64, "$.cart", errors);
        }
    }
}

fn validate_cross_item_rule(
    rule: &Rule,
    input: &schema::cart_validations_generate_run::CartValidationsGenerateRunInput,
    errors: &mut Vec<schema::ValidationError>,
) {
    let cart = input.cart();
    let scope_base = rule.scope.split('_').next().unwrap_or("");

    let mut count_a = 0i64;
    let mut count_b = 0i64;

    for line in cart.lines().iter() {
        let targets_a: Vec<_> = rule
            .targets
            .iter()
            .filter(|t| t.group_id.unwrap_or(1) == 1)
            .cloned()
            .collect();

        let targets_b: Vec<_> = rule
            .targets
            .iter()
            .filter(|t| t.group_id == Some(2))
            .cloned()
            .collect();

        if is_target_match(line, &targets_a, scope_base) {
            count_a += *line.quantity() as i64;
        }
        if is_target_match(line, &targets_b, scope_base) {
            count_b += *line.quantity() as i64;
        }
    }

    let mut failed = false;

    match rule.constraint.as_str() {
        "forbidden" | "mutually_exclusive" => {
            if count_a > 0 && count_b > 0 {
                failed = true;
            }
        }
        "required" | "required_together" => {
            if count_a > 0 && count_b == 0 {
                failed = true;
            }
        }
        "max" | "max_combined" => {
            if let Some(limit) = rule.measurement_value {
                if (count_a + count_b) as f64 > limit {
                    failed = true;
                }
            }
        }
        _ => {}
    }

    if failed {
        errors.push(schema::ValidationError {
            message: rule
                .error_message
                .clone()
                .unwrap_or_else(|| format!("Validation failed for rule: {}", rule.name)),
            target: "$.cart".to_owned(),
        });
    }
}

fn is_target_match(
    line: &CartLine,
    targets: &[RuleTarget],
    scope: &str,
) -> bool {
    let merchandise = line.merchandise();

    if let Merchandise::ProductVariant(variant) = merchandise {
        let variant_id = variant.id();
        let product_id = variant.product().id();

        return targets.iter().any(|target| {
            if scope == "product" && target.target_type == "product" {
                target.id == *product_id
            } else if scope == "variant" && target.target_type == "variant" {
                target.id == *variant_id
            } else {
                false
            }
        });
    }

    false
}

fn check_constraint(
    rule: &Rule,
    value: f64,
    target_path: &str,
    errors: &mut Vec<schema::ValidationError>,
) {
    let mut failed = false;

    if let Some(threshold) = rule.measurement_value {
        match rule.constraint.as_str() {
            "min" => {
                if value < threshold {
                    failed = true;
                }
            }
            "max" => {
                if value > threshold {
                    failed = true;
                }
            }
            "exact" => {
                if (value - threshold).abs() > 0.001 {
                    failed = true;
                }
            }
            "range" => {
                if value < threshold {
                    failed = true;
                } else if let Some(max) = rule.measurement_value_max {
                    if value > max {
                        failed = true;
                    }
                }
            }
            "forbidden" => {
                if value > 0.0 {
                    failed = true;
                }
            }
            "required" => {
                if value == 0.0 {
                    failed = true;
                }
            }
            _ => {}
        }
    }

    if failed {
        errors.push(schema::ValidationError {
            message: rule
                .error_message
                .clone()
                .unwrap_or_else(|| format!("Validation failed for rule: {}", rule.name)),
            target: target_path.to_owned(),
        });
    }
}

fn check_conditions(rule: &Rule, input: &schema::cart_validations_generate_run::CartValidationsGenerateRunInput) -> bool {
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
