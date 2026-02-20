
interface CartLine {
    id: string;
    quantity: number;
    price: number;
    title?: string;
    productId?: string;
    variantId?: string;
    groupId?: number;
}

interface ValidationContext {
    cartLines: CartLine[];
    country?: string;
    currency?: string;
    customerType?: string;
}

export const checkConditionsWithReason = (rule: any, context: ValidationContext): { match: boolean; reason?: string } => {
    if (!rule.conditions || rule.conditions.length === 0) return { match: true };

    const country = (context.country || "").toUpperCase();
    const currency = (context.currency || "").toUpperCase();
    const customerType = (context.customerType || "Guest");

    for (const cond of rule.conditions) {
        let actualValue = "";
        let targetValue = String(cond.value).toUpperCase();

        switch (cond.attribute) {
            case 'Country': actualValue = country; break;
            case 'Currency': actualValue = currency; break;
            case 'Customer Type': actualValue = customerType; break;
            default: return { match: false, reason: `Unknown attribute: ${cond.attribute}` };
        }

        actualValue = actualValue.toUpperCase();
        let match = false;

        if (cond.operator === 'Equals' || cond.operator === 'equals') match = actualValue === targetValue;
        else if (cond.operator === 'Not Equal' || cond.operator === 'not_equals') match = actualValue !== targetValue;
        else if (cond.operator === 'In List' || cond.operator === 'in_list') {
            match = targetValue.split(',').map(s => s.trim()).includes(actualValue);
        }
        else if (cond.operator === 'Not In List' || cond.operator === 'not_in_list') {
            match = !targetValue.split(',').map(s => s.trim()).includes(actualValue);
        }
        else {
            match = false; // Unknown operator
        }

        if (!match) return { match: false, reason: `Condition failed: ${cond.attribute} (${actualValue}) ${cond.operator} ${cond.value}` };
    }
    return { match: true };
};

export const checkConditions = (rule: any, context: ValidationContext): boolean => {
    return checkConditionsWithReason(rule, context).match;
};

export const checkConstraint = (rule: any, value: number): boolean => {
    const threshold = Number(rule.measurementValue);
    switch (rule.constraint) {
        case 'min': return value < threshold;
        case 'max': return value > threshold;
        case 'exact': return value !== threshold;
        case 'range':
            return value < threshold || (rule.measurementValueMax !== undefined && value > Number(rule.measurementValueMax));
        case 'forbidden': return value > 0;
        case 'required': return value === 0;
        default: return false;
    }
};

export const validateRule = (rule: any, context: ValidationContext): { valid: boolean; message?: string; constraintDetail?: string; skipped?: boolean; skipReason?: string; debugInfo?: string } => {
    let failed = false;
    let debugInfo = "";

    // 0. Check Conditions
    const condCheck = checkConditionsWithReason(rule, context);
    if (!condCheck.match) {
        return { valid: true, skipped: true, skipReason: condCheck.reason };
    }

    // 1. Calculate Totals
    const totalQuantity = context.cartLines.reduce((sum, line) => sum + line.quantity, 0);
    const totalAmount = context.cartLines.reduce((sum, line) => sum + (line.price * line.quantity), 0);

    // 2. Scope Check
    if (rule.scope === 'cart') {
        // Cart scope: validate ENTIRE cart (all items), not just targets
        if (rule.measurement === 'quantity') {
            debugInfo = `Cart Qty: ${totalQuantity} vs ${rule.constraint} ${rule.measurementValue}`;
            if (checkConstraint(rule, totalQuantity)) failed = true;
        } else if (rule.measurement === 'monetary_amount' || rule.measurement === 'amount') {
            debugInfo = `Cart Amt: ${totalAmount} vs ${rule.constraint} ${rule.measurementValue}`;
            if (checkConstraint(rule, totalAmount)) failed = true;
        } else {
            debugInfo = `Unhandled measurement: ${rule.measurement} for cart scope`;
        }
    }
    else if (['product', 'variant', 'collection'].includes(rule.scope)) {
        let checked = false;
        for (const line of context.cartLines) {
            if (rule.measurement === 'quantity') {
                checked = true;
                if (checkConstraint(rule, line.quantity)) {
                    failed = true;
                    debugInfo = `Line ${line.title} Qty: ${line.quantity} blocked`;
                    break;
                }
            }
        }
        if (!checked) debugInfo = `No lines checked (measurement ${rule.measurement})`;
        else if (!failed) debugInfo = `Checked ${context.cartLines.length} lines, all passed`;
    }
    else if (['product_product', 'variant_variant', 'collection_collection'].includes(rule.scope)) {
        let countA = 0;
        let countB = 0;

        context.cartLines.forEach((line: any) => {
            if (line.groupId === 1) countA += line.quantity;
            if (line.groupId === 2) countB += line.quantity;
        });

        debugInfo = `Group A: ${countA}, Group B: ${countB}`;

        switch (rule.constraint) {
            case 'forbidden':
            case 'mutually_exclusive':
                if (countA > 0 && countB > 0) failed = true;
                break;
            case 'required':
            case 'required_together':
                if (countA > 0 && countB === 0) failed = true;
                break;
            case 'max':
            case 'max_combined':
                if ((countA + countB) > Number(rule.measurementValue)) failed = true;
                break;
        }
    }

    if (failed) {
        return {
            valid: false,
            message: rule.errorMessageEn || "Validation failed",
            constraintDetail: `${rule.measurement} ${rule.constraint} ${rule.measurementValue}`,
            debugInfo
        };
    }

    return { valid: true, debugInfo };
};
