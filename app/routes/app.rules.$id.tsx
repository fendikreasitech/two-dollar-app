import {
    Page,
    Layout,
    Card,
    BlockStack,
    TextField,
    Select,
    InlineGrid,
    Text,
    Box,
    useBreakpoints,
    Divider,
    Button,
    InlineStack,
    Checkbox,
    Banner,
    Tag,
    Modal,
    Spinner,
    Badge,
} from "@shopify/polaris";
import { useState, useCallback, useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import {
    CartIcon,
    CollectionIcon,
    ProductIcon,
    VariantIcon,
    AppsIcon,
    ArrowUpIcon,
    ArrowDownIcon,
    TargetIcon,
    ChartHistogramFullIcon,
    CheckCircleIcon,
    ClockIcon,
    PlayIcon,
    XSmallIcon,
    LinkIcon,
    DuplicateIcon,
    MagicIcon
} from "@shopify/polaris-icons";

export default function EditRule() {
    const navigate = useNavigate();
    const params = useParams();
    const { smUp } = useBreakpoints();

    // Form State
    const [ruleName, setRuleName] = useState("");
    const [description, setDescription] = useState("");
    const [status, setStatus] = useState("draft");
    const [priority, setPriority] = useState("medium");

    // Scope State
    const [selectedScope, setSelectedScope] = useState("cart");

    // Targets State
    const [selectedResources, setSelectedResources] = useState<any[]>([]);
    const [selectedResourcesSecondary, setSelectedResourcesSecondary] = useState<any[]>([]);

    // Constraint State
    const [selectedConstraint, setSelectedConstraint] = useState("max");

    // Measurement State
    const [measurementType, setMeasurementType] = useState("quantity");
    const [measurementValue, setMeasurementValue] = useState("1");
    const [measurementValueMax, setMeasurementValueMax] = useState("10");

    // Error Message State
    const [errorMessageEn, setErrorMessageEn] = useState("");
    const [errorMessageId, setErrorMessageId] = useState("");

    const [enforcement, setEnforcement] = useState({
        checkout: true,
        addToCart: false,
        cartUpdate: false,
        payment: false,
    });

    const handleEnforcementChange = (field: keyof typeof enforcement) => (newChecked: boolean) => {
        setEnforcement((prev) => ({ ...prev, [field]: newChecked }));
    };

    // Conditions State
    const [conditions, setConditions] = useState<{ id: string; attribute: string; operator: string; value: string }[]>([]);

    // Validation State
    const [hasOverlapError, setHasOverlapError] = useState(false);

    // Helper function to check for overlapping selections
    const checkForOverlap = (groupA: any[], groupB: any[]) => {
        const groupAIds = new Set(groupA.map(item => item.id));
        const groupBIds = new Set(groupB.map(item => item.id));
        const intersection = [...groupAIds].filter(id => groupBIds.has(id));
        return intersection.length > 0;
    };

    // Helper function to filter out overlapping items
    const filterOverlappingItems = (items: any[], otherGroupItems: any[]) => {
        const otherGroupIds = new Set(otherGroupItems.map(item => item.id));
        return items.filter(item => !otherGroupIds.has(item.id));
    };

    // Loading State
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // AI Refinement State
    const [aiRefineModalOpen, setAiRefineModalOpen] = useState(false);
    const [aiRefineLoading, setAiRefineLoading] = useState(false);
    const [aiRefineError, setAiRefineError] = useState<string | null>(null);
    const [aiRefinements, setAiRefinements] = useState<any[]>([]);
    const [aiRefineSummary, setAiRefineSummary] = useState<string>("");
    const [aiProvider, setAiProvider] = useState<string>("gemini");
    const [aiAvailable, setAiAvailable] = useState(false);

    // Check AI availability on mount
    useEffect(() => {
        fetch("/api/ai/suggestions", { credentials: "include" })
            .then(res => res.json())
            .then(data => {
                if (data.providers && data.providers.length > 0) {
                    setAiAvailable(true);
                    if (data.defaultProvider) {
                        setAiProvider(data.defaultProvider);
                    }
                }
            })
            .catch(() => {});
    }, []);

    // Fetch AI refinements
    const handleFetchAIRefinements = useCallback(async () => {
        if (!params.id) return;

        setAiRefineLoading(true);
        setAiRefineError(null);
        setAiRefinements([]);
        setAiRefineSummary("");

        try {
            const res = await fetch("/api/ai/refine", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                    ruleId: params.id,
                    provider: aiProvider
                })
            });

            const data = await res.json();

            if (!res.ok) {
                setAiRefineError(data.error || "Failed to get refinements");
            } else {
                setAiRefinements(data.refinements || []);
                setAiRefineSummary(data.summary || "");
            }
        } catch (err: any) {
            setAiRefineError(err.message || "Network error");
        } finally {
            setAiRefineLoading(false);
        }
    }, [params.id, aiProvider]);

    // Apply a single refinement
    const applyRefinement = useCallback((refinement: any) => {
        const field = refinement.field;
        const newValue = refinement.suggestedValue;

        switch (field) {
            case "measurementValue":
                setMeasurementValue(String(newValue));
                break;
            case "measurementValueMax":
                setMeasurementValueMax(String(newValue));
                break;
            case "errorMessageEn":
                setErrorMessageEn(newValue);
                break;
            case "errorMessageId":
                setErrorMessageId(newValue);
                break;
            case "status":
                setStatus(newValue);
                break;
            case "priority":
                setPriority(newValue);
                break;
            case "enforcement.addToCart":
                setEnforcement(prev => ({ ...prev, addToCart: newValue }));
                break;
            case "enforcement.cartUpdate":
                setEnforcement(prev => ({ ...prev, cartUpdate: newValue }));
                break;
            case "enforcement.checkout":
                setEnforcement(prev => ({ ...prev, checkout: newValue }));
                break;
            case "enforcement.payment":
                setEnforcement(prev => ({ ...prev, payment: newValue }));
                break;
            default:
                console.log(`Cannot auto-apply refinement for field: ${field}`);
        }

        // Remove applied refinement from list
        setAiRefinements(prev => prev.filter(r => r.field !== field));
    }, []);

    const CONDITION_ATTRIBUTES = [
        { label: "Country", value: "country" },
        { label: "Region", value: "region" },
        { label: "Customer Type", value: "customer_type" },
        { label: "Currency", value: "currency" },
        { label: "Shipping Method", value: "shipping_method" },
        { label: "Time/Date", value: "time_date" },
    ];

    const CONDITION_OPERATORS = [
        { label: "Equals", value: "equals" },
        { label: "Not Equal", value: "not_equals" },
        { label: "Greater Than", value: "greater_than" },
        { label: "Less Than", value: "less_than" },
        { label: "In List", value: "in_list" },
        { label: "Not In List", value: "not_in_list" },
    ];

    const handleAddCondition = () => {
        setConditions([
            ...conditions,
            { id: Math.random().toString(36).substr(2, 9), attribute: "country", operator: "equals", value: "" },
        ]);
    };

    const handleRemoveCondition = (id: string) => {
        setConditions(conditions.filter((c) => c.id !== id));
    };

    const handleConditionChange = (id: string, field: "attribute" | "operator" | "value", newValue: string) => {
        setConditions(conditions.map((c) => (c.id === id ? { ...c, [field]: newValue } : c)));
    };

    // Mock Data Loading
    useEffect(() => {
        if (params.id) {
            // Fetch rule data from API
            const fetchRule = async () => {
                try {
                    setLoading(true);
                    const res = await fetch(`/api/rules/${params.id}`, {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                    });

                    if (!res.ok) {
                        const data = await res.json();
                        throw new Error(data.error || 'Failed to fetch rule');
                    }

                    const data = await res.json();
                    const rule = data.rule;

                    // Populate form with rule data
                    setRuleName(rule.name || '');
                    setDescription(rule.description || '');
                    setStatus(rule.status?.toLowerCase() || 'draft');
                    setPriority(rule.priority?.toLowerCase() || 'medium');

                    // Map scope
                    setSelectedScope(rule.scope?.toLowerCase() || 'cart');

                    // Map constraint
                    setSelectedConstraint(rule.constraint?.toLowerCase() || 'min');

                    // Map measurement
                    let measureType = 'quantity';
                    if (rule.measurement === 'monetary_amount') measureType = 'amount';
                    else if (rule.measurement === 'item_count') measureType = 'unique_items';
                    else if (rule.measurement === 'presence') measureType = 'presence';
                    setMeasurementType(measureType);

                    // Set measurement values
                    setMeasurementValue(rule.measurementValue?.toString() || '1');
                    setMeasurementValueMax(rule.measurementValueMax?.toString() || '10');

                    // Set error messages
                    setErrorMessageEn(rule.errorMessageEn || '');
                    setErrorMessageId(rule.errorMessageId || '');

                    // Set enforcement
                    setEnforcement({
                        checkout: rule.enforcementCheckout ?? true,
                        addToCart: rule.enforcementAddToCart ?? false,
                        cartUpdate: rule.enforcementCartUpdate ?? false,
                        payment: rule.enforcementPayment ?? false,
                    });

                    // Set targets (convert DB format to selectedResources format)
                    if (rule.targets && Array.isArray(rule.targets)) {
                        const group1 = rule.targets.filter((t: any) => (t.groupId ?? 1) === 1);
                        const group2 = rule.targets.filter((t: any) => (t.groupId ?? 1) === 2);

                        setSelectedResources(
                            group1.map((t: any) => ({
                                id: t.resourceId,
                                title: t.resourceId, // This might need to be fetched from Shopify API
                            }))
                        );

                        setSelectedResourcesSecondary(
                            group2.map((t: any) => ({
                                id: t.resourceId,
                                title: t.resourceId, // This might need to be fetched from Shopify API
                            }))
                        );
                    }

                    // Set conditions (convert DB format to form format)
                    if (rule.conditions && Array.isArray(rule.conditions)) {
                        setConditions(
                            rule.conditions.map((c: any) => ({
                                id: c.id,
                                attribute: c.attribute,
                                operator: c.operator,
                                value: c.value,
                            }))
                        );
                    }

                    setError(null);
                } catch (err: any) {
                    console.error('Fetch rule error:', err);
                    setError(err.message || 'Failed to load rule');
                } finally {
                    setLoading(false);
                }
            };

            fetchRule();
        }
    }, [params.id]);


    const selectProducts = async (isSecondary: boolean = false) => {
        const isVariantScope = selectedScope.includes('variant');
        const isCollectionScope = selectedScope.includes('collection');
        const currentSelection = isSecondary ? selectedResourcesSecondary : selectedResources;
        const otherGroupSelection = isSecondary ? selectedResources : selectedResourcesSecondary;

        const pickerOptions: any = {
            type: isCollectionScope ? "collection" : "product",
            action: "select",
            multiple: true,
            selectionIds: currentSelection.map(r => ({ id: r.id })),
        };

        // For cross-scope validations, create a NOT query to exclude items already selected in the other group
        if (selectedScope.includes('_') && otherGroupSelection.length > 0) {
            // Extract numeric IDs from GraphQL GIDs (gid://shopify/Product/123 -> 123)
            const excludeIds = otherGroupSelection.map(r => {
                const match = r.id.match(/\/(\d+)$/);
                return match ? match[1] : r.id;
            });

            // Build NOT query to exclude these IDs
            const notQuery = excludeIds.map(id => `-id:${id}`).join(' ');

            if (!pickerOptions.filter) pickerOptions.filter = {};
            pickerOptions.filter.query = notQuery;
        }

        if (pickerOptions.type === "product") {
            if (!pickerOptions.filter) pickerOptions.filter = {};
            const existingQuery = pickerOptions.filter.query || '';
            const variantQuery = isVariantScope ? "has_only_default_variant:false" : "has_only_default_variant:true";
            pickerOptions.filter.query = existingQuery ? `${existingQuery} ${variantQuery}` : variantQuery;
            pickerOptions.filter.variants = isVariantScope;
        }

        const selection = await (window as any).shopify.resourcePicker(pickerOptions);

        if (selection) {
            let finalizedSelection = selection;
            if (isVariantScope && pickerOptions.type === "product") {
                // Flatten variants from selected products
                finalizedSelection = selection.flatMap((p: any) =>
                    (p.variants || []).map((v: any) => ({
                        ...v,
                        title: v.title === "Default Title" ? p.title : `${p.title} - ${v.title}`,
                    }))
                );
            }

            // Since we're already filtering at picker level for cross-scope validations,
            // we don't need additional filtering here
            if (isSecondary) {
                setSelectedResourcesSecondary(finalizedSelection);
                // Check for overlap after setting (should be zero due to picker filtering)
                setTimeout(() => {
                    setHasOverlapError(checkForOverlap(selectedResources, finalizedSelection));
                }, 0);
            } else {
                setSelectedResources(finalizedSelection);
                // Check for overlap after setting (should be zero due to picker filtering)
                setTimeout(() => {
                    setHasOverlapError(checkForOverlap(finalizedSelection, selectedResourcesSecondary));
                }, 0);
            }
        }
    };

    const removeResource = (id: string, isSecondary: boolean = false) => {
        if (isSecondary) {
            const newSecondary = selectedResourcesSecondary.filter((r) => r.id !== id);
            setSelectedResourcesSecondary(newSecondary);
            // Check for overlap after removal
            if (selectedScope.includes('_')) {
                setTimeout(() => {
                    setHasOverlapError(checkForOverlap(selectedResources, newSecondary));
                }, 0);
            }
        } else {
            const newPrimary = selectedResources.filter((r) => r.id !== id);
            setSelectedResources(newPrimary);
            // Check for overlap after removal
            if (selectedScope.includes('_')) {
                setTimeout(() => {
                    setHasOverlapError(checkForOverlap(newPrimary, selectedResourcesSecondary));
                }, 0);
            }
        }
    };

    // Helper to format number with thousands separator
    const formatNumber = (value: string) => {
        if (!value) return "";
        const parts = value.split(".");
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return parts.join(".");
    };

    const unformatNumber = (value: string) => {
        // Remove commas and non-numeric characters (allow digits and one decimal point if needed, for now stripping all non-digits/dots)
        // To be safe for currency, we allow digits and dots.
        return value.replace(/[^0-9.]/g, "");
    };

    // Update Rule handler
    const handleUpdate = async () => {
        // Validate for overlapping selections in cross-scope rules
        if (selectedScope.includes('_') && checkForOverlap(selectedResources, selectedResourcesSecondary)) {
            alert('Cannot update rule: Group A and Group B cannot have the same items. Please remove duplicate selections.');
            return;
        }

        // map measurement types to backend enum
        const measurementMap: Record<string, string> = {
            quantity: 'quantity',
            amount: 'monetary_amount',
            unique_items: 'item_count',
            presence: 'presence',
        };

        const body = {
            name: ruleName,
            description,
            status,
            priority,
            scope: selectedScope,
            constraint: selectedConstraint,
            measurement: measurementMap[measurementType] || measurementType,
            measurementValue: measurementValue ? Number(unformatNumber(measurementValue)) : null,
            measurementValueMax: measurementValueMax ? Number(unformatNumber(measurementValueMax)) : null,
            enforcement,
            errorMessageEn,
            errorMessageId,
            targets: [
                ...selectedResources.map((r) => ({
                    resourceType: selectedScope.includes('product') ? 'product' : (selectedScope.includes('variant') ? 'variant' : (selectedScope.includes('collection') ? 'collection' : 'product')),
                    resourceId: r.id,
                    groupId: 1
                })),
                ...selectedResourcesSecondary.map((r) => ({
                    resourceType: selectedScope.includes('product') ? 'product' : (selectedScope.includes('variant') ? 'variant' : (selectedScope.includes('collection') ? 'collection' : 'product')),
                    resourceId: r.id,
                    groupId: 2
                }))
            ],
            conditions: conditions.map((c) => ({ attribute: c.attribute, operator: c.operator, value: c.value })),
        };

        try {
            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            const shopDomain = (window as any).SHOP_DOMAIN;
            if (shopDomain) headers['x-shopify-shop-domain'] = shopDomain;

            const res = await fetch(`/api/rules/${params.id}`, {
                method: 'PUT',
                headers,
                body: JSON.stringify(body),
                credentials: 'include',
            });

            const data = await res.json();
            if (res.ok) {
                alert('Rule updated successfully!');
                navigate('/app/rules');
            } else {
                alert(data.error || 'Failed to update rule');
            }
        } catch (err) {
            console.error(err);
            alert('Failed to update rule');
        }
    };

    // Helper to get labels
    const getLabel = (type: string, isRange: boolean, isMax: boolean) => {
        if (isRange) {
            return isMax ? "Maximum Value" : "Minimum Value";
        }
        switch (type) {
            case 'quantity': return "Value (Unit)";
            case 'amount': return "Value (Currency)";
            case 'unique_items': return "Value (Item)";
            case 'presence': return "Value";
            default: return "Value (units)";
        }
    };

    // Helper for tiles with disabled state
    const renderTile = (
        id: string,
        label: string,
        description: string,
        IconComponent: React.FunctionComponent<React.SVGProps<SVGSVGElement>>,
        isSelected: boolean,
        onClick: () => void,
        disabled: boolean = false
    ) => (
        <div
            onClick={!disabled ? onClick : undefined}
            style={{
                cursor: disabled ? "not-allowed" : "pointer",
                border: isSelected ? "2px solid #303030" : "1px solid #dcdcdc",
                borderRadius: "8px",
                padding: "16px",
                backgroundColor: isSelected ? "#f9fafb" : (disabled ? "#f4f4f4" : "white"),
                opacity: disabled ? 0.5 : 1,
                position: "relative",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                gap: "8px"
            }}
        >
            <div style={{ color: "#303030" }}>
                <IconComponent width={24} height={24} />
            </div>
            <BlockStack gap="100">
                <Text as="h3" variant="headingSm" fontWeight="medium">
                    {label}
                </Text>
                <Text as="p" variant="bodySm" tone="subdued">
                    {description}
                </Text>
            </BlockStack>
            {isSelected && (
                <div style={{ position: "absolute", top: "12px", right: "12px" }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#303030' }}></div>
                </div>
            )}
        </div>
    );

    // Validation Logic

    const SCOPE_RULES: Record<string, { constraints: string[], measures: Record<string, string[]> }> = {
        cart: {
            constraints: ['min', 'max', 'exact', 'range', 'required', 'forbidden'],
            measures: {
                min: ['amount', 'quantity'],
                max: ['amount', 'quantity'],
                exact: ['amount'],
                range: ['amount'],
                required: ['presence'],
                forbidden: ['presence'],
            }
        },
        collection: {
            constraints: ['min', 'max', 'exact', 'range', 'required', 'forbidden'],
            measures: {
                min: ['quantity'],
                max: ['quantity'],
                exact: ['quantity'],
                range: ['quantity'],
                required: ['presence'],
                forbidden: ['presence'],
            }
        },
        product: {
            constraints: ['min', 'max', 'exact', 'range', 'required', 'forbidden'],
            measures: {
                min: ['quantity'],
                max: ['quantity'],
                exact: ['quantity'],
                range: ['quantity'],
                required: ['presence'],
                forbidden: ['presence'],
            }
        },
        variant: {
            constraints: ['min', 'max', 'exact', 'range', 'required', 'forbidden'],
            measures: {
                min: ['quantity'],
                max: ['quantity'],
                exact: ['quantity'],
                range: ['quantity'],
                required: ['presence'],
                forbidden: ['presence'],
            }
        },
        product_product: {
            constraints: ['mutually_exclusive', 'required_together', 'max_combined'],
            measures: {
                mutually_exclusive: ['presence'],
                required_together: ['presence'],
                max_combined: ['quantity']
            }
        },
        variant_variant: {
            constraints: ['mutually_exclusive', 'required_together', 'max_combined'],
            measures: {
                mutually_exclusive: ['presence'],
                required_together: ['presence'],
                max_combined: ['quantity']
            }
        },
        collection_collection: {
            constraints: ['mutually_exclusive', 'required_together'],
            measures: {
                mutually_exclusive: ['presence'],
                required_together: ['presence']
            }
        }
    };

    const handleScopeChange = (newScope: string) => {
        // Reset selected resources if moving between product, variant, or collection bases
        const baseScope = (scope: string) => scope.includes('variant') ? 'variant' : (scope.includes('collection') ? 'collection' : 'product');
        if (baseScope(selectedScope) !== baseScope(newScope)) {
            setSelectedResources([]);
            setSelectedResourcesSecondary([]);
        }

        // Reset overlap error when changing scope
        setHasOverlapError(false);

        setSelectedScope(newScope);

        // Validate Constraint
        const rule = SCOPE_RULES[newScope];
        if (rule) {
            let nextConstraint = selectedConstraint;
            if (!rule.constraints.includes(selectedConstraint)) {
                nextConstraint = rule.constraints[0];
                setSelectedConstraint(nextConstraint);
            }

            // Validate Measure with the next constraint
            const validMeasures = rule.measures[nextConstraint];
            if (validMeasures && !validMeasures.includes(measurementType)) {
                setMeasurementType(validMeasures[0]);
            }
        }
    };

    const handleConstraintChange = (newConstraint: string) => {
        setSelectedConstraint(newConstraint);

        // Validate Measure
        const rule = SCOPE_RULES[selectedScope];
        if (rule) {
            const validMeasures = rule.measures[newConstraint];
            if (validMeasures && !validMeasures.includes(measurementType)) {
                setMeasurementType(validMeasures[0]);
            }
        }
    };

    // Derived State for UI
    const isConstraintDisabled = (constraintId: string) => {
        const rule = SCOPE_RULES[selectedScope];
        return rule ? !rule.constraints.includes(constraintId) : false;
    };

    const getValidMeasurementOptions = () => {
        const allOptions = [
            { label: "Quantity (Number of items)", value: "quantity" },
            { label: "Monetary Amount (Total price value)", value: "amount" },
            { label: "Item Count (Unique items in cart)", value: "unique_items" },
            { label: "Presence (Item exists or not)", value: "presence" },
        ];

        const rule = SCOPE_RULES[selectedScope];
        if (rule) {
            const validValues = rule.measures[selectedConstraint];
            if (validValues) {
                return allOptions.filter(opt => validValues.includes(opt.value));
            }
        }
        return allOptions;
    };

    return (
        <Page
            title="Edit Rule"
            backAction={{ content: "Rules", onAction: () => navigate("/app/rules") }}
            fullWidth
        >
            {error && (
                <Box padding="400">
                    <Banner title="Error" tone="critical">
                        <Text as="p">{error}</Text>
                    </Banner>
                </Box>
            )}

            {loading ? (
                <Card>
                    <BlockStack gap="400" align="center">
                        <Text as="p">Loading rule...</Text>
                    </BlockStack>
                </Card>
            ) : (

            <div style={{
                display: "grid",
                gridTemplateColumns: smUp ? "2fr 1fr" : "1fr",
                gap: "20px",
                alignItems: "start"
            }}>
                {/* Main Content */}
                <div style={{ minWidth: 0 }}>
                    <BlockStack gap="500">
                        {/* Basic Information */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">BASIC INFORMATION</Text>
                                <TextField
                                    label="Rule Name"
                                    value={ruleName}
                                    onChange={setRuleName}
                                    placeholder="e.g., Max 2 Alcohol Units - Singapore"
                                    autoComplete="off"
                                />
                                <TextField
                                    label="Description"
                                    value={description}
                                    onChange={setDescription}
                                    placeholder="Describe what this rule does..."
                                    multiline={3}
                                    autoComplete="off"
                                />
                                <InlineGrid columns={2} gap="400">
                                    <Select
                                        label="Status"
                                        options={[
                                            { label: "Draft", value: "draft" },
                                            { label: "Testing", value: "testing" },
                                            { label: "Active", value: "active" },
                                            { label: "Inactive", value: "inactive" },
                                        ]}
                                        value={status}
                                        onChange={setStatus}
                                    />
                                    <Select
                                        label="Priority"
                                        options={[
                                            { label: "Low", value: "low" },
                                            { label: "Medium", value: "medium" },
                                            { label: "High", value: "high" },
                                        ]}
                                        value={priority}
                                        onChange={setPriority}
                                    />
                                </InlineGrid>
                            </BlockStack>
                        </Card>

                        {/* Scope */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">SCOPE (WHAT TO VALIDATE)</Text>
                                <div style={{ display: 'grid', gridTemplateColumns: smUp ? 'repeat(3, 1fr)' : '1fr', gap: '12px' }}>
                                    {renderTile('cart', 'Cart', 'Apply to entire cart', CartIcon, selectedScope === 'cart', () => handleScopeChange('cart'))}
                                    {renderTile('collection', 'Collection', 'Apply to product collections', CollectionIcon, selectedScope === 'collection', () => handleScopeChange('collection'))}
                                    {renderTile('product', 'Product', 'Apply to specific products', ProductIcon, selectedScope === 'product', () => handleScopeChange('product'))}
                                    {renderTile('variant', 'Variant', 'Apply to product variants', VariantIcon, selectedScope === 'variant', () => handleScopeChange('variant'))}
                                    {renderTile('product_product', 'Product <--> Product', 'Match product vs product', ProductIcon, selectedScope === 'product_product', () => handleScopeChange('product_product'))}
                                    {renderTile('variant_variant', 'Variant <--> Variant', 'Match variant vs variant', VariantIcon, selectedScope === 'variant_variant', () => handleScopeChange('variant_variant'))}
                                    {renderTile('collection_collection', 'Collection <--> Collection', 'Match collection vs collection', CollectionIcon, selectedScope === 'collection_collection', () => handleScopeChange('collection_collection'))}
                                </div>
                            </BlockStack>
                        </Card>

                        {/* Targets (Conditional) */}
                        {selectedScope !== 'cart' && (
                            <Card>
                                <BlockStack gap="400">
                                    <Text as="h2" variant="headingMd">TARGETS (SELECT PRODUCTS)</Text>

                                    {/* Overlap Error Banner */}
                                    {hasOverlapError && selectedScope.includes('_') && (
                                        <Banner tone="critical">
                                            <Text as="p">
                                                Group A and Group B cannot have the same items. Please remove duplicate selections.
                                            </Text>
                                        </Banner>
                                    )}

                                    <BlockStack gap="200">
                                        <Text as="p" fontWeight="medium">
                                            {selectedScope.includes('_') ? "Group A (Source Items)" : "Selected Items"}
                                        </Text>
                                        <TextField
                                            labelHidden
                                            label="Select Products"
                                            value={selectedResources.length > 0 ? `${selectedResources.length} items selected` : ""}
                                            placeholder="Search and select..."
                                            autoComplete="off"
                                            prefix={<TargetIcon />}
                                            onFocus={() => selectProducts(false)}
                                        />
                                        {selectedResources.length > 0 && (
                                            <InlineStack gap="200">
                                                {selectedResources.map((resource) => (
                                                    <Tag key={resource.id} onRemove={() => removeResource(resource.id, false)}>
                                                        {resource.title}
                                                    </Tag>
                                                ))}
                                            </InlineStack>
                                        )}
                                    </BlockStack>

                                    {selectedScope.includes('_') && (
                                        <BlockStack gap="200">
                                            <Divider />
                                            <Text as="p" fontWeight="medium">Group B (Comparison Items)</Text>
                                            <TextField
                                                labelHidden
                                                label="Select Products"
                                                value={selectedResourcesSecondary.length > 0 ? `${selectedResourcesSecondary.length} items selected` : ""}
                                                placeholder="Search and select..."
                                                autoComplete="off"
                                                prefix={<TargetIcon />}
                                                onFocus={() => selectProducts(true)}
                                            />
                                            {selectedResourcesSecondary.length > 0 && (
                                                <InlineStack gap="200">
                                                    {selectedResourcesSecondary.map((resource) => (
                                                        <Tag key={resource.id} onRemove={() => removeResource(resource.id, true)}>
                                                            {resource.title}
                                                        </Tag>
                                                    ))}
                                                </InlineStack>
                                            )}
                                        </BlockStack>
                                    )}

                                    <Text as="p" variant="bodySm" tone="subdued">
                                        {selectedScope.includes('_')
                                            ? "Define two groups of products to compare against each other for this rule. Note: Group A and Group B must contain different items."
                                            : "Search and select products from the catalog to apply this rule to specific items."
                                        }
                                    </Text>
                                </BlockStack>
                            </Card>
                        )}

                        {/* Constraint Type */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">CONSTRAINT TYPE</Text>
                                <div style={{ display: 'grid', gridTemplateColumns: smUp ? 'repeat(3, 1fr)' : '1fr', gap: '12px' }}>
                                    {renderTile('min', 'Minimum', 'Set minimum value required', ArrowUpIcon, selectedConstraint === 'min', () => handleConstraintChange('min'), isConstraintDisabled('min'))}
                                    {renderTile('max', 'Maximum', 'Set maximum value allowed', ArrowDownIcon, selectedConstraint === 'max', () => handleConstraintChange('max'), isConstraintDisabled('max'))}
                                    {renderTile('exact', 'Exact', 'Require exact value', TargetIcon, selectedConstraint === 'exact', () => handleConstraintChange('exact'), isConstraintDisabled('exact'))}
                                    {renderTile('range', 'Range', 'Set minimum and maximum range', ChartHistogramFullIcon, selectedConstraint === 'range', () => handleConstraintChange('range'), isConstraintDisabled('range'))}
                                    {renderTile('forbidden', 'Forbidden', 'Item cannot be present in cart', XSmallIcon, selectedConstraint === 'forbidden', () => handleConstraintChange('forbidden'), isConstraintDisabled('forbidden'))}
                                    {renderTile('required', 'Required', 'Item must be present in cart', CheckCircleIcon, selectedConstraint === 'required', () => handleConstraintChange('required'), isConstraintDisabled('required'))}
                                    {renderTile('mutually_exclusive', 'Mutually Exclusive', 'Items cannot be in cart together', XSmallIcon, selectedConstraint === 'mutually_exclusive', () => handleConstraintChange('mutually_exclusive'), isConstraintDisabled('mutually_exclusive'))}
                                    {renderTile('required_together', 'Required Together', 'Items must be in cart together', LinkIcon, selectedConstraint === 'required_together', () => handleConstraintChange('required_together'), isConstraintDisabled('required_together'))}
                                    {renderTile('max_combined', 'Max Combined', 'Strict limit on combined qty', DuplicateIcon, selectedConstraint === 'max_combined', () => handleConstraintChange('max_combined'), isConstraintDisabled('max_combined'))}
                                </div>
                            </BlockStack>
                        </Card>

                        {/* Measurement */}
                        <Card>
                            <BlockStack gap="400">

                                <Text as="h2" variant="headingMd">MEASUREMENT (WHAT TO MEASURE)</Text>
                                <Select
                                    label="Measurement Type"
                                    options={getValidMeasurementOptions()}
                                    value={measurementType}
                                    onChange={setMeasurementType}
                                />
                                {selectedConstraint === 'range' ? (
                                    <InlineGrid columns={2} gap="400">
                                        <TextField
                                            label={getLabel(measurementType, true, false)}
                                            value={formatNumber(measurementValue)}
                                            onChange={(val) => setMeasurementValue(unformatNumber(val))}
                                            type="text"
                                            autoComplete="off"
                                        />
                                        <TextField
                                            label={getLabel(measurementType, true, true)}
                                            value={formatNumber(measurementValueMax)}
                                            onChange={(val) => setMeasurementValueMax(unformatNumber(val))}
                                            type="text"
                                            autoComplete="off"
                                        />
                                    </InlineGrid>
                                ) : (
                                    <TextField
                                        label={getLabel(measurementType, false, false)}
                                        value={formatNumber(measurementValue)}
                                        onChange={(val) => setMeasurementValue(unformatNumber(val))}
                                        type="text"
                                        autoComplete="off"
                                    />
                                )}
                            </BlockStack>
                        </Card>

                        {/* Conditions */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">CONDITIONS (WHEN TO APPLY)</Text>

                                {conditions.length === 0 ? (
                                    <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                                        <Text as="p" alignment="center" tone="subdued">No conditions added. Rule will apply globally.</Text>
                                    </Box>
                                ) : (
                                    <BlockStack gap="400">
                                        {conditions.map((condition) => (
                                            <InlineStack key={condition.id} gap="400" align="start" blockAlign="center">
                                                <div style={{ flex: 1 }}>
                                                    <Select
                                                        label="Attribute"
                                                        labelHidden
                                                        options={CONDITION_ATTRIBUTES}
                                                        value={condition.attribute}
                                                        onChange={(val) => handleConditionChange(condition.id, "attribute", val)}
                                                    />
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <Select
                                                        label="Operator"
                                                        labelHidden
                                                        options={CONDITION_OPERATORS}
                                                        value={condition.operator}
                                                        onChange={(val) => handleConditionChange(condition.id, "operator", val)}
                                                    />
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <TextField
                                                        label="Value"
                                                        labelHidden
                                                        value={condition.value}
                                                        onChange={(val) => handleConditionChange(condition.id, "value", val)}
                                                        autoComplete="off"
                                                        placeholder="Enter value..."
                                                    />
                                                </div>
                                                <Button
                                                    icon={XSmallIcon}
                                                    variant="plain"
                                                    tone="critical"
                                                    onClick={() => handleRemoveCondition(condition.id)}
                                                    accessibilityLabel="Remove condition"
                                                />
                                            </InlineStack>
                                        ))}
                                    </BlockStack>
                                )}

                                <Button variant="tertiary" icon={ArrowUpIcon} onClick={handleAddCondition}>
                                    Add Condition (AND Logic)
                                </Button>
                            </BlockStack>
                        </Card>


                        {/* Enforcement Points */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">ENFORCEMENT POINTS</Text>
                                <InlineGrid columns={2} gap="400">
                                    <Checkbox
                                        label="Add to Cart"
                                        checked={enforcement.addToCart}
                                        onChange={handleEnforcementChange('addToCart')}
                                    />
                                    <Checkbox
                                        label="Cart Update"
                                        checked={enforcement.cartUpdate}
                                        onChange={handleEnforcementChange('cartUpdate')}
                                    />
                                    <Checkbox
                                        label="Checkout"
                                        checked={enforcement.checkout}
                                        onChange={handleEnforcementChange('checkout')}
                                    />
                                    <Checkbox
                                        label="Payment"
                                        checked={enforcement.payment}
                                        onChange={handleEnforcementChange('payment')}
                                    />
                                </InlineGrid>
                            </BlockStack>
                        </Card>

                        {/* Error Messages */}
                        <Card>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">ERROR MESSAGES</Text>
                                <TextField
                                    label="English Message *"
                                    value={errorMessageEn}
                                    onChange={setErrorMessageEn}
                                    placeholder="Message shown to customers when validation fails..."
                                    multiline={2}
                                    autoComplete="off"
                                />
                                <TextField
                                    label="Default Local Language Message (Optional)"
                                    value={errorMessageId}
                                    onChange={setErrorMessageId}
                                    placeholder="Pesan dalam bahasa Indonesia..."
                                    multiline={2}
                                    autoComplete="off"
                                />
                            </BlockStack>
                        </Card>
                    </BlockStack>
                </div>

                {/* Sidebar */}
                <div style={{ position: "sticky", top: "20px", zIndex: 10 }}>
                    <BlockStack gap="500">
                        {/* Rule Preview */}
                        <Card>
                            <BlockStack gap="400">
                                <InlineStack align="space-between">
                                    <Text as="h2" variant="headingSm">RULE PREVIEW</Text>
                                </InlineStack>
                                <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                                    <Text as="p" fontWeight="bold">
                                        IF <Text as="span" tone="critical">{selectedScope}</Text>
                                    </Text>
                                    <BlockStack gap="100">
                                        <Text as="p" variant="bodySm">
                                            Group A: {selectedResources.length} items
                                        </Text>
                                        {selectedScope.includes('_') && (
                                            <Text as="p" variant="bodySm">
                                                Group B: {selectedResourcesSecondary.length} items
                                            </Text>
                                        )}
                                    </BlockStack>
                                    <Text as="p" fontWeight="bold">
                                        THEN <Text as="span" tone="critical">{selectedConstraint} </Text>
                                        <Text as="span" tone="caution">{measurementType} </Text>
                                        = <Text as="span" tone="success">
                                            {selectedConstraint === 'range' ? `${measurementValue} - ${measurementValueMax}` : measurementValue}
                                        </Text>
                                    </Text>
                                    <Text as="p" fontWeight="bold">
                                        AT <Text as="span" tone="critical">{Object.keys(enforcement).filter(k => enforcement[k as keyof typeof enforcement]).join(", ") || "checkout"}</Text>
                                    </Text>
                                    {conditions.length > 0 && (
                                        <BlockStack gap="100">
                                            {conditions.map((condition, index) => (
                                                <Text key={condition.id} as="p" fontWeight="bold">
                                                    AND <Text as="span" tone="critical">{condition.attribute} </Text>
                                                    <Text as="span" tone="caution">{condition.operator} </Text>
                                                    <Text as="span" tone="success">{condition.value}</Text>
                                                </Text>
                                            ))}
                                        </BlockStack>
                                    )}
                                </Box>
                            </BlockStack>
                        </Card>

                        {/* Actions */}
                        <Card>
                            <BlockStack gap="200">
                                <Text as="h2" variant="headingSm">Actions</Text>
                                <Button variant="primary" fullWidth onClick={handleUpdate} disabled={loading}>
                                    {loading ? 'Updating...' : 'Update Rule'}
                                </Button>
                                {aiAvailable && (
                                    <Button
                                        fullWidth
                                        icon={MagicIcon}
                                        onClick={() => {
                                            setAiRefineModalOpen(true);
                                            handleFetchAIRefinements();
                                        }}
                                        disabled={loading}
                                    >
                                        Improve with AI
                                    </Button>
                                )}
                                <Button fullWidth onClick={() => navigate("/app/rules")} disabled={loading}>Cancel</Button>
                            </BlockStack>
                        </Card>

                        {/* AI Refinement Modal */}
                        <Modal
                            open={aiRefineModalOpen}
                            onClose={() => setAiRefineModalOpen(false)}
                            title="🔧 AI Rule Improvements"
                            size="large"
                        >
                            <Modal.Section>
                                <BlockStack gap="400">
                                    {/* Loading state */}
                                    {aiRefineLoading && (
                                        <Box padding="600">
                                            <InlineStack align="center" gap="300">
                                                <Spinner size="small" />
                                                <Text as="span">Analyzing rule with {aiProvider === "openai" ? "OpenAI" : "Gemini"}...</Text>
                                            </InlineStack>
                                        </Box>
                                    )}

                                    {/* Error state */}
                                    {aiRefineError && (
                                        <Banner tone="critical">
                                            <p>{aiRefineError}</p>
                                        </Banner>
                                    )}

                                    {/* Summary */}
                                    {!aiRefineLoading && !aiRefineError && aiRefineSummary && (
                                        <Card>
                                            <BlockStack gap="200">
                                                <Text as="h3" variant="headingSm">Analysis Summary</Text>
                                                <Text as="p">{aiRefineSummary}</Text>
                                            </BlockStack>
                                        </Card>
                                    )}

                                    {/* Refinements list */}
                                    {!aiRefineLoading && !aiRefineError && aiRefinements.length > 0 && (
                                        <BlockStack gap="300">
                                            <Text as="h3" variant="headingSm">Suggested Improvements</Text>
                                            {aiRefinements.map((refinement, idx) => (
                                                <Card key={idx}>
                                                    <BlockStack gap="200">
                                                        <InlineStack align="space-between" blockAlign="start">
                                                            <BlockStack gap="100">
                                                                <Badge tone="info">{refinement.field}</Badge>
                                                                <InlineStack gap="200">
                                                                    <Text as="span" tone="subdued">Current:</Text>
                                                                    <Text as="span" fontWeight="semibold">
                                                                        {String(refinement.currentValue)}
                                                                    </Text>
                                                                    <Text as="span" tone="subdued">→</Text>
                                                                    <Text as="span" fontWeight="semibold" tone="success">
                                                                        {String(refinement.suggestedValue)}
                                                                    </Text>
                                                                </InlineStack>
                                                            </BlockStack>
                                                            <Button
                                                                size="slim"
                                                                onClick={() => applyRefinement(refinement)}
                                                            >
                                                                Apply
                                                            </Button>
                                                        </InlineStack>
                                                        <Text as="p" variant="bodySm" tone="subdued">
                                                            {refinement.reasoning}
                                                        </Text>
                                                    </BlockStack>
                                                </Card>
                                            ))}
                                        </BlockStack>
                                    )}

                                    {/* Empty state */}
                                    {!aiRefineLoading && !aiRefineError && aiRefinements.length === 0 && aiRefineSummary && (
                                        <Banner tone="success">
                                            <p>This rule looks well configured! No improvements suggested.</p>
                                        </Banner>
                                    )}

                                    {/* Refresh button */}
                                    {!aiRefineLoading && (
                                        <InlineStack align="end">
                                            <Button onClick={handleFetchAIRefinements}>
                                                Analyze Again
                                            </Button>
                                        </InlineStack>
                                    )}
                                </BlockStack>
                            </Modal.Section>
                        </Modal>
                    </BlockStack>
                </div>
            </div >
            )}
        </Page >
    );
}
