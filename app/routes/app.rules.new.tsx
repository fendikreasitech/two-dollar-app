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
    Badge,
    Modal,
    TextContainer,
} from "@shopify/polaris";
import { useState, useCallback, useRef, useEffect } from "react";
import { useNavigate, useLoaderData } from "react-router";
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
    DuplicateIcon
} from "@shopify/polaris-icons";
import { useTutorial, TUTORIAL_STEPS, TutorialSpotlight, TutorialPopover } from "../components/Tutorial";
import { validateRule } from "../utils/evaluator";
import { authenticate } from "../shopify.server";

// Loader: Fetch Active Plan for UI Logic
export const loader = async ({ request }: any) => {
    const { admin, session } = await authenticate.admin(request);
    const shop = session.shop;

    // Fetch Active Subscription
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

    let activePlanName = 'Trial';
    if (activeSubs.length > 0 && activeSubs[0].status === 'ACTIVE') {
        activePlanName = activeSubs[0].name;
    }

    // DEV MODE OVERRIDE
    if (process.env.NODE_ENV === 'development') {
        activePlanName = 'Cart Rules';
    }

    return { activePlanName, shop };
};

export default function CreateRule() {
    const { activePlanName, shop } = useLoaderData<typeof loader>();
    const navigate = useNavigate();
    const { smUp } = useBreakpoints();

    // Tutorial hooks and refs
    const { isActive, currentStep, nextStep, previousStep, goToStep, completeTutorial } = useTutorial();
    const ruleNameRef = useRef<HTMLDivElement>(null);
    const scopeRef = useRef<HTMLDivElement>(null);
    const targetRef = useRef<HTMLDivElement>(null);
    const constraintRef = useRef<HTMLDivElement>(null);
    const measurementRef = useRef<HTMLDivElement>(null);
    const conditionsRef = useRef<HTMLDivElement>(null);
    const valueRef = useRef<HTMLDivElement>(null);
    const enforcementRef = useRef<HTMLDivElement>(null);
    const errorMessageRef = useRef<HTMLDivElement>(null);
    const previewRef = useRef<HTMLDivElement>(null);
    const createButtonRef = useRef<HTMLDivElement>(null);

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

    // Error Modal State
    const [errorModalOpen, setErrorModalOpen] = useState(false);
    const [errorModalMessage, setErrorModalMessage] = useState("");
    const [errorModalTitle, setErrorModalTitle] = useState("Limit Reached");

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

    // Auto-scroll when tutorial step changes
    useEffect(() => {
        if (!isActive) return;

        const scrollToRef = (ref: React.RefObject<HTMLDivElement>) => {
            if (ref.current) {
                setTimeout(() => {
                    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 100);
            }
        };

        switch (currentStep) {
            case TUTORIAL_STEPS.RULE_NAME:
                scrollToRef(ruleNameRef);
                break;
            case TUTORIAL_STEPS.RULE_SCOPE:
                scrollToRef(scopeRef);
                break;
            case TUTORIAL_STEPS.RULE_TARGETS:
                scrollToRef(targetRef);
                break;
            case TUTORIAL_STEPS.RULE_CONSTRAINT:
                scrollToRef(constraintRef);
                break;
            case TUTORIAL_STEPS.RULE_MEASUREMENT:
                scrollToRef(measurementRef);
                break;
            case TUTORIAL_STEPS.RULE_ENFORCEMENT:
                scrollToRef(enforcementRef);
                break;
            case TUTORIAL_STEPS.RULE_ERROR_MESSAGE:
                scrollToRef(errorMessageRef);
                break;
            case TUTORIAL_STEPS.RULE_PREVIEW:
                scrollToRef(previewRef);
                break;
            case TUTORIAL_STEPS.CREATE_RULE:
                scrollToRef(createButtonRef);
                break;
        }
    }, [currentStep, isActive]);

    // Auto-skip RULE_VALUE step (step 8) as it's already covered in MEASUREMENT
    useEffect(() => {
        if (isActive && currentStep === TUTORIAL_STEPS.RULE_VALUE) {
            console.log('[Tutorial] Auto-skipping RULE_VALUE step');
            nextStep();
        }
    }, [isActive, currentStep, nextStep]);

    // Auto-skip RULE_TARGETS step (step 5) when scope is 'cart' (no targets needed for cart scope)
    // This handles edge case where user resumes tutorial at step 5 with cart scope already selected
    useEffect(() => {
        if (isActive && currentStep === TUTORIAL_STEPS.RULE_TARGETS && selectedScope === 'cart') {
            console.log('[Tutorial] Auto-skipping RULE_TARGETS step for cart scope');
            goToStep(TUTORIAL_STEPS.RULE_CONSTRAINT);
        }
    }, [isActive, currentStep, selectedScope, goToStep]);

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

    // Create Rule handler
    const handleCreate = async () => {
        // Validate for overlapping selections in cross-scope rules
        if (selectedScope.includes('_') && checkForOverlap(selectedResources, selectedResourcesSecondary)) {
            setErrorModalTitle("Invalid Selection");
            setErrorModalMessage('Cannot create rule: Group A and Group B cannot have the same items. Please remove duplicate selections.');
            setErrorModalOpen(true);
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
            // Use shop from loader (server-verified) -> fallback to window -> undefined
            shop: shop || (window as any).SHOP_DOMAIN || undefined,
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

            const res = await fetch('/api/rules', {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                credentials: 'include',
            });

            const data = await res.json();
            if (res.ok) {
                if (data?.dummy) {
                    setErrorModalTitle("Configuration Notice");
                    setErrorModalMessage('Rule created as a DUMMY entry because the shop could not be derived. Please complete app auth or update the rule once a valid shop is available.');
                    setErrorModalOpen(true);
                }

                // Complete tutorial if active
                if (isActive) {
                    goToStep(TUTORIAL_STEPS.SUCCESS);
                }

                navigate('/app/rules');
            } else {
                setErrorModalTitle("Unable to Create Rule");
                if (data?.missing && Array.isArray(data.missing)) {
                    setErrorModalMessage(`Missing required fields: ${data.missing.join(', ')}`);
                } else {
                    setErrorModalMessage(data.error || 'Failed to create rule');
                    // Specifically handle plan string for better UI
                    if (data.error && data.error.includes("Your plan")) {
                        setErrorModalTitle("Plan Restriction");
                    }
                }
                setErrorModalOpen(true);
            }
        } catch (err) {
            console.error(err);
            setErrorModalTitle("System Error");
            setErrorModalMessage('Failed to create rule. Please check your connection and try again.');
            setErrorModalOpen(true);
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

    // Plan <-> Scope Mapping
    const isScopeAllowed = (scope: string) => {
        if (activePlanName === 'Complete Rules') return { allowed: true };
        if (activePlanName === 'Trial') return { allowed: true }; // Trial allows all scopes (but blocks activation)

        const allowedMap: Record<string, string[]> = {
            'Cart Rules': ['cart'],
            'Product Rules': ['product'],
            'Variant Rules': ['variant'],
            'Collection Rules': ['collection'],
            'Combination Rules': ['product_product', 'variant_variant', 'collection_collection']
        };

        const allowedScopes = allowedMap[activePlanName];
        if (allowedScopes && allowedScopes.includes(scope)) return { allowed: true };

        // Find which plan unlocks this scope
        let requiredPlan = "Unknown Plan";
        for (const [plan, scopes] of Object.entries(allowedMap)) {
            if (scopes.includes(scope)) {
                requiredPlan = plan;
                break;
            }
        }
        return { allowed: false, reason: `Requires ${requiredPlan}` };
    };

    // Helper for tiles with disabled state and Plan Flags
    const renderTile = (
        id: string,
        label: string,
        description: string,
        IconComponent: React.FunctionComponent<React.SVGProps<SVGSVGElement>>,
        isSelected: boolean,
        onClick: () => void,
        disabled: boolean = false
    ) => {
        // Check scope validity against plan (only if not a simplistic constraint tile)
        // We use 'disabled' arg for constraints, but for Scope tiles we check the plan.
        let isLocked = false;
        let lockReason = "";

        // Naive check: if 'disabled' is explicitly passed (constraints), honor it.
        // If not, check if this 'id' is a scope key.
        const scopeKeys = ['cart', 'product', 'variant', 'collection', 'product_product', 'variant_variant', 'collection_collection'];
        if (scopeKeys.includes(id)) {
            const check = isScopeAllowed(id);
            if (!check.allowed) {
                isLocked = true;
                lockReason = check.reason || "Locked";
            }
        }

        // We only physically disable if it's a constraint mismatch (disabled prop).
        // For plan restrictions (isLocked), we allow clicking but show a badge.
        const effectiveDisabled = disabled;

        return (
            <div
                onClick={!effectiveDisabled ? onClick : undefined}
                style={{
                    cursor: effectiveDisabled ? "not-allowed" : "pointer",
                    border: isSelected ? "2px solid #303030" : "1px solid #dcdcdc",
                    borderRadius: "8px",
                    padding: "16px",
                    backgroundColor: isSelected ? "#f9fafb" : (effectiveDisabled ? "#f4f4f4" : "white"),
                    opacity: effectiveDisabled ? 0.6 : 1,
                    position: "relative",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px"
                }}
            >
                <InlineStack align="space-between">
                    <div style={{ color: "#303030" }}>
                        <IconComponent width={24} height={24} />
                    </div>
                    {isLocked && (
                        <Badge tone="attention">Draft Only</Badge>
                    )}
                    {!isLocked && activePlanName !== 'Trial' && activePlanName !== 'Complete Rules' && scopeKeys.includes(id) && (
                        <Badge tone="success">Included</Badge>
                    )}
                </InlineStack>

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
        )
    };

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

    // Tutorial step display helpers — conditionally hide RULE_TARGETS when scope is 'cart'
    const hasTargetsStep = selectedScope !== 'cart';
    const totalDisplaySteps = hasTargetsStep ? 12 : 11;
    const getDisplayStep = (actualStep: number): number => {
        // When targets step is hidden, all steps after RULE_SCOPE shift down by 1
        if (!hasTargetsStep && actualStep > TUTORIAL_STEPS.RULE_SCOPE) {
            return actualStep - 1;
        }
        return actualStep;
    };

    return (
        <>
            {/* Tutorial Spotlights for each step */}
            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_NAME}
                targetRef={ruleNameRef}
            >
                <TutorialPopover
                    title="Enter a Rule Name"
                    content="Give your rule a descriptive name. For example: 'Max 2 Alcohol Units - Singapore' or 'Min $50 for Free Shipping'"
                    onNext={nextStep}
                    onPrevious={() => {
                        console.log('[CreateRule] User clicked previous from RULE_NAME, navigating back to rules page');
                        goToStep(TUTORIAL_STEPS.HIGHLIGHT_ADD_RULE);
                        navigate("/app/rules");
                    }}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_NAME)} of ${totalDisplaySteps}`}
                    nextLabel="Continue"
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_SCOPE}
                targetRef={scopeRef}
            >
                <TutorialPopover
                    title="Choose a Scope"
                    content="Select what this rule should validate. Start with 'Product' to validate specific products. You can use 'Cart' to validate the entire cart."
                    onNext={() => {
                        // Skip RULE_TARGETS entirely when scope is 'cart'
                        if (selectedScope === 'cart') {
                            goToStep(TUTORIAL_STEPS.RULE_CONSTRAINT);
                        } else {
                            nextStep();
                        }
                    }}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_SCOPE)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_TARGETS}
                targetRef={targetRef}
            >
                <TutorialPopover
                    title="Select Target Products"
                    content="Choose which products this rule applies to. Click 'Select Products' to browse your catalog. You can select multiple products."
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_TARGETS)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_CONSTRAINT}
                targetRef={constraintRef}
            >
                <TutorialPopover
                    title="Set a Constraint"
                    content="Choose the type of constraint. 'Maximum' sets a limit customers can't exceed. 'Minimum' requires a minimum quantity or amount."
                    onNext={nextStep}
                    onPrevious={() => {
                        // Skip back over RULE_TARGETS when scope is 'cart'
                        if (selectedScope === 'cart') {
                            goToStep(TUTORIAL_STEPS.RULE_SCOPE);
                        } else {
                            previousStep();
                        }
                    }}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_CONSTRAINT)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_MEASUREMENT}
                targetRef={measurementRef}
            >
                <TutorialPopover
                    title="Choose What to Measure"
                    content="Select 'Quantity' to count items, or 'Monetary Amount' to validate based on price. Enter the value in the field below."
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_MEASUREMENT)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_CONDITIONS}
                targetRef={conditionsRef}
            >
                <TutorialPopover
                    title="Set Conditions (Optional)"
                    content="Add conditions to apply this rule only in specific situations, e.g. by country, customer type, or shipping method. Leave empty to apply globally."
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_CONDITIONS)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_ENFORCEMENT}
                targetRef={enforcementRef}
            >
                <TutorialPopover
                    title="Set Enforcement Points"
                    content="Choose where this rule should be enforced. 'Checkout' is recommended for most rules. You can enable multiple enforcement points."
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_ENFORCEMENT)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_ERROR_MESSAGE}
                targetRef={errorMessageRef}
                popoverPosition="top"
            >
                <TutorialPopover
                    title="Set Error Message"
                    content="Enter the message customers will see if they violate this rule. Be clear and helpful! Example: 'Maximum 2 alcohol units per order'"
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_ERROR_MESSAGE)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.RULE_PREVIEW}
                targetRef={previewRef}
            >
                <TutorialPopover
                    title="Review Your Rule"
                    content="Check the preview to make sure your rule logic is correct. If everything looks good, scroll down to create your rule!"
                    onNext={nextStep}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.RULE_PREVIEW)} of ${totalDisplaySteps}`}
                />
            </TutorialSpotlight>

            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.CREATE_RULE}
                targetRef={createButtonRef}
                popoverPosition="top"
            >
                <TutorialPopover
                    title="Create Your Rule!"
                    content="Click 'Create Rule' to save your first validation rule. Your rule will be ready to protect your store!"
                    onNext={() => { }}
                    onPrevious={previousStep}
                    stepInfo={`Step ${getDisplayStep(TUTORIAL_STEPS.CREATE_RULE)} of ${totalDisplaySteps}`}
                    showNext={false}
                />
            </TutorialSpotlight>

            <Page
                title="Create New Rule"
                backAction={{ content: "Rules", onAction: () => navigate("/app/rules") }}
                fullWidth
            >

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
                            <div ref={ruleNameRef}>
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
                            </div>

                            {/* Scope */}
                            <div ref={scopeRef}>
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
                            </div>

                            {/* Targets (Conditional) */}
                            {selectedScope !== 'cart' && (
                                <div ref={targetRef}>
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
                                </div>
                            )}

                            {/* Constraint Type */}
                            <div ref={constraintRef}>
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
                            </div>

                            {/* Measurement */}
                            <div ref={measurementRef}>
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
                            </div>

                            {/* Conditions */}
                            <div ref={conditionsRef}>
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
                            </div>

                            {/* Enforcement Points */}
                            <div ref={enforcementRef}>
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
                            </div>

                            {/* Error Messages */}
                            <div ref={errorMessageRef}>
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
                            </div>
                        </BlockStack>
                    </div>

                    {/* Sidebar */}
                    <div style={{ position: "sticky", top: "20px", zIndex: 10 }}>
                        <BlockStack gap="500">
                            {/* Rule Preview */}
                            <div ref={previewRef}>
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
                            </div>


                            {/* Actions */}
                            <div ref={createButtonRef}>
                                <Card>
                                    <BlockStack gap="200">
                                        <Text as="h2" variant="headingSm">Actions</Text>
                                        <Button variant="primary" fullWidth onClick={handleCreate}>Create Rule</Button>
                                        <Button fullWidth>Cancel</Button>
                                    </BlockStack>
                                </Card>
                            </div>
                        </BlockStack>
                    </div>
                </div>
            </Page>

            {/* Error / Notification Modal */}
            <Modal
                open={errorModalOpen}
                onClose={() => setErrorModalOpen(false)}
                title={errorModalTitle}
                primaryAction={{
                    content: 'Close',
                    onAction: () => setErrorModalOpen(false),
                }}
            >
                <Modal.Section>
                    <TextContainer>
                        <p>{errorModalMessage}</p>
                    </TextContainer>
                </Modal.Section>
            </Modal>
        </>
    );
}
