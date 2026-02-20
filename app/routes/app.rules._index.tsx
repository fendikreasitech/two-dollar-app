import {
    Page,
    Layout,
    Card,
    Tabs,
    Text,
    BlockStack,
    Button,
    Banner,
    IndexTable,
    useIndexResourceState,
    Badge,
    type BadgeProps,
    Popover,
    ActionList,
    Icon,
    IndexTableProps,
    TextField,
    InlineStack,
    IndexFilters,
    useSetIndexFiltersMode,
    IndexFiltersMode,
    ChoiceList,
    RangeSlider,
    useBreakpoints,
    Tooltip,
    Modal,
    Spinner,
    Select,
    Box,
    Divider as PolarisDiv,
} from "@shopify/polaris";
import { MenuHorizontalIcon, SearchIcon, CartIcon, CartFilledIcon, CreditCardIcon, MoneyIcon, MagicIcon } from "@shopify/polaris-icons";
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useNavigate, useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { useTutorial, TUTORIAL_STEPS, TutorialSpotlight, TutorialPopover, SuccessModal } from "../components/Tutorial";

export default function RulesPage() {
    const navigate = useNavigate();
    const loaderData = useLoaderData() as { rules: any[] } | null;
    const [selected, setSelected] = useState(0);
    const [sortColumnIndex, setSortColumnIndex] = useState(0);
    const [sortDirection, setSortDirection] = useState<IndexTableProps["sortDirection"]>("ascending");
    const [queryValue, setQueryValue] = useState("");

    // Tutorial hooks
    const { isActive, currentStep, nextStep, previousStep, goToStep } = useTutorial();
    const addRuleButtonRef = useRef<HTMLDivElement>(null);

    // IndexFilters state
    const [statusFilters, setStatusFilters] = useState<string[]>([]);
    const [scopeFilters, setScopeFilters] = useState<string[]>([]);
    const [constraintFilters, setConstraintFilters] = useState<string[]>([]);
    const [measureFilters, setMeasureFilters] = useState<string[]>([]);

    const { mode, setMode } = useSetIndexFiltersMode(IndexFiltersMode.Filtering);

    const handleQueryValueChange = useCallback((value: string) => setQueryValue(value), []);

    const handleQueryClear = useCallback(() => {
        setQueryValue("");
        setRemoteResults(null);
    }, []);

    const handleTabChange = useCallback(
        (selectedTabIndex: number) => setSelected(selectedTabIndex),
        [],
    );

    const tabs = [
        {
            id: "all-rules-1",
            content: "All Rules",
            accessibilityLabel: "All rules",
            panelID: "all-rules-content-1",
        },
        {
            id: "conflicts-1",
            content: "Conflicts",
            panelID: "conflicts-content-1",
        },
        {
            id: "resolution-history-1",
            content: "Resolution History",
            panelID: "resolution-history-content-1",
        },
        {
            id: "validation-1",
            content: "Validation",
            panelID: "validation-content-1",
        },
    ];



    const initialRules = loaderData?.rules ?? [];
    const [clientRules, setClientRules] = useState<any[]>(initialRules);
    useEffect(() => setClientRules(initialRules), [initialRules]);
    const [remoteResults, setRemoteResults] = useState<any[] | null>(null);
    const rules = remoteResults ?? clientRules;

    // AI Suggestions state
    const [aiModalOpen, setAiModalOpen] = useState(false);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);
    const [aiProvider, setAiProvider] = useState<string>("gemini");
    const [availableProviders, setAvailableProviders] = useState<string[]>([]);
    const [creatingRule, setCreatingRule] = useState<string | null>(null);

    // Check AI availability on mount
    useEffect(() => {
        fetch("/api/ai/suggestions", { credentials: "include" })
            .then(res => res.json())
            .then(data => {
                if (data.providers) {
                    setAvailableProviders(data.providers);
                    if (data.defaultProvider) {
                        setAiProvider(data.defaultProvider);
                    }
                }
            })
            .catch(() => {});
    }, []);

    // Fetch AI suggestions
    const handleFetchAISuggestions = useCallback(async () => {
        setAiLoading(true);
        setAiError(null);
        setAiSuggestions([]);

        try {
            const res = await fetch("/api/ai/suggestions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ provider: aiProvider })
            });

            const data = await res.json();

            if (!res.ok) {
                setAiError(data.error || "Failed to get suggestions");
            } else {
                setAiSuggestions(data.suggestions || []);
            }
        } catch (err: any) {
            setAiError(err.message || "Network error");
        } finally {
            setAiLoading(false);
        }
    }, [aiProvider]);

    // Create rule from AI suggestion
    const handleCreateFromSuggestion = useCallback(async (suggestion: any) => {
        setCreatingRule(suggestion.name);
        try {
            const res = await fetch("/api/rules", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                    name: suggestion.name,
                    description: suggestion.description,
                    status: "draft",
                    scope: suggestion.scope,
                    constraint: suggestion.constraint,
                    measurement: suggestion.measurement,
                    measurementValue: suggestion.measurementValue,
                    measurementValueMax: suggestion.measurementValueMax,
                    enforcement: suggestion.enforcement,
                    errorMessageEn: suggestion.errorMessageEn,
                    errorMessageId: suggestion.errorMessageId || suggestion.errorMessageEn,
                    targets: [],
                    conditions: []
                })
            });

            const data = await res.json();
            if (res.ok && data.rule) {
                // Navigate to edit the new rule
                navigate(`/app/rules/${data.rule.id}`);
            } else {
                alert(data.error || "Failed to create rule");
            }
        } catch (err: any) {
            alert(err.message || "Network error");
        } finally {
            setCreatingRule(null);
        }
    }, [navigate]);

    // Auto-advance from NAVIGATE_TO_RULES to HIGHLIGHT_ADD_RULE when user reaches this page
    const hasAdvancedRef = useRef(false);

    // Debug: Log ref status
    useEffect(() => {
        console.log('[RulesPage] addRuleButtonRef status:', {
            current: addRuleButtonRef.current,
            isActive,
            currentStep,
            stepName: Object.keys(TUTORIAL_STEPS).find(k => TUTORIAL_STEPS[k as keyof typeof TUTORIAL_STEPS] === currentStep)
        });
    }, [isActive, currentStep]);

    useEffect(() => {
        if (isActive && currentStep === TUTORIAL_STEPS.NAVIGATE_TO_RULES && !hasAdvancedRef.current) {
            console.log('[RulesPage] Auto-advancing from step 1 (NAVIGATE_TO_RULES) to step 2 (HIGHLIGHT_ADD_RULE)');

            // Mark as advanced immediately to prevent double-execution in Strict Mode
            hasAdvancedRef.current = true;

            // Increased delay to ensure page and ref are fully rendered
            // NOTE: We intentionally don't return a cleanup function because we want
            // the timer to complete even if React re-renders (e.g., Strict Mode)
            setTimeout(() => {
                console.log('[RulesPage] Executing nextStep, addRuleButtonRef.current:', addRuleButtonRef.current);
                nextStep();
            }, 300); // Reduced delay since hasAdvancedRef prevents double execution
        }
    }, [isActive, currentStep, nextStep]);

    // Debounced server-side search when queryValue changes
    useEffect(() => {
        if (!queryValue) {
            setRemoteResults(null);
            return;
        }

        const id = setTimeout(async () => {
            try {
                const url = `/api/rules/search?q=${encodeURIComponent(queryValue)}`;
                const res = await fetch(url, { credentials: 'include' });
                console.debug('Search request', url, 'status', res.status);
                if (res.ok) {
                    const data = await res.json();
                    console.debug('Search results count', Array.isArray(data.rules) ? data.rules.length : 0);
                    const serverRules = data.rules ?? [];
                    if (serverRules.length === 0) {
                        // Fallback: try searching the initial loader data locally (trimmed, case-insensitive)
                        const qTrim = queryValue.trim().toLowerCase();
                        const localMatches = initialRules.filter((r: any) => (r.name || '').toLowerCase().includes(qTrim));
                        // Prefer exact name matches if present
                        const exactLocal = initialRules.filter((r: any) => (r.name || '').toLowerCase() === qTrim);
                        if (exactLocal.length > 0) {
                            console.debug('Using exact local match fallback', exactLocal.length);
                            setRemoteResults(exactLocal);
                        } else if (localMatches.length > 0) {
                            console.debug('Using local contains fallback', localMatches.length);
                            setRemoteResults(localMatches);
                        } else {
                            setRemoteResults([]);
                        }
                    } else {
                        setRemoteResults(serverRules);
                    }
                } else if (res.status === 401) {
                    console.warn('Search unauthorized (401) — session may be missing');
                    // fallback to local matches when unauthorized
                    const qTrim = queryValue.trim().toLowerCase();
                    const localMatches = initialRules.filter((r: any) => (r.name || '').toLowerCase().includes(qTrim));
                    setRemoteResults(localMatches);
                } else {
                    console.warn('Search request failed', res.status);
                    const qTrim = queryValue.trim().toLowerCase();
                    const localMatches = initialRules.filter((r: any) => (r.name || '').toLowerCase().includes(qTrim));
                    setRemoteResults(localMatches);
                }
            } catch (err) {
                console.error('Search error', err);
                setRemoteResults([]);
            }
        }, 300);

        return () => clearTimeout(id);
    }, [queryValue]);

    const sortedRules = useMemo(() => {
        let sortedDetails = [...rules];

        // Apply status filters
        if (statusFilters.length > 0) {
            sortedDetails = sortedDetails.filter((rule) =>
                statusFilters.includes(rule.status)
            );
        }

        // Apply scope filters
        if (scopeFilters.length > 0) {
            sortedDetails = sortedDetails.filter((rule) =>
                scopeFilters.includes(rule.scope)
            );
        }

        // Apply constraint filters
        if (constraintFilters.length > 0) {
            sortedDetails = sortedDetails.filter((rule) =>
                constraintFilters.includes(rule.constraint)
            );
        }

        // Apply measure filters
        if (measureFilters.length > 0) {
            sortedDetails = sortedDetails.filter((rule) =>
                measureFilters.includes(rule.measure)
            );
        }

        sortedDetails.sort((a, b) => {
            let valueA: any;
            let valueB: any;

            switch (sortColumnIndex) {
                case 0: valueA = a.name; valueB = b.name; break;
                case 1: valueA = a.status; valueB = b.status; break;
                case 2: valueA = a.scope; valueB = b.scope; break;
                case 3: valueA = a.constraint; valueB = b.constraint; break;
                case 4: valueA = a.measure; valueB = b.measure; break;
                case 5: valueA = a.condition; valueB = b.condition; break;
                case 6: valueA = a.dimension; valueB = b.dimension; break;
                case 7: valueA = a.triggered; valueB = b.triggered; break;
                case 8: valueA = a.blocked; valueB = b.blocked; break;
                default: return 0;
            }

            if (typeof valueA === 'string' && typeof valueB === 'string') {
                return sortDirection === 'ascending'
                    ? valueA.localeCompare(valueB)
                    : valueB.localeCompare(valueA);
            } else {
                return sortDirection === 'ascending'
                    ? (valueA > valueB ? 1 : -1)
                    : (valueA < valueB ? 1 : -1);
            }
        });
        return sortedDetails;
    }, [rules, sortColumnIndex, sortDirection, statusFilters, scopeFilters, constraintFilters, measureFilters]);


    const rulesResourceName = { singular: "rule", plural: "rules" };
    const {
        selectedResources: selectedRules,
        allResourcesSelected: allRulesSelected,
        handleSelectionChange: handleRuleSelectionChange,
    } = useIndexResourceState(sortedRules);

    const handleSort = (
        index: number,
        direction: IndexTableProps["sortDirection"],
    ) => {
        setSortColumnIndex(index);
        setSortDirection(direction);
    };

    // Filter handlers
    const handleStatusFilterChange = useCallback((value: string[]) => {
        setStatusFilters(value);
    }, []);

    const handleScopeFilterChange = useCallback((value: string[]) => {
        setScopeFilters(value);
    }, []);

    const handleConstraintFilterChange = useCallback((value: string[]) => {
        setConstraintFilters(value);
    }, []);

    const handleMeasureFilterChange = useCallback((value: string[]) => {
        setMeasureFilters(value);
    }, []);

    const handleFiltersClearAll = useCallback(() => {
        setStatusFilters([]);
        setScopeFilters([]);
        setConstraintFilters([]);
        setMeasureFilters([]);
    }, []);

    interface AppliedFilter {
        key: string;
        label: string;
        onRemove: () => void;
    }

    const appliedFilters: AppliedFilter[] = [];
    if (statusFilters.length > 0) {
        const key = 'status';
        appliedFilters.push({
            key,
            label: `Status (${statusFilters.length})`,
            onRemove: handleStatusFilterChange.bind(null, []),
        });
    }
    if (scopeFilters.length > 0) {
        const key = 'scope';
        appliedFilters.push({
            key,
            label: `Scope (${scopeFilters.length})`,
            onRemove: handleScopeFilterChange.bind(null, []),
        });
    }
    if (constraintFilters.length > 0) {
        const key = 'constraint';
        appliedFilters.push({
            key,
            label: `Constraint (${constraintFilters.length})`,
            onRemove: handleConstraintFilterChange.bind(null, []),
        });
    }
    if (measureFilters.length > 0) {
        const key = 'measure';
        appliedFilters.push({
            key,
            label: `Measure (${measureFilters.length})`,
            onRemove: handleMeasureFilterChange.bind(null, []),
        });
    }

    const filters = [
        {
            key: 'status',
            label: 'Status',
            filter: (
                <ChoiceList
                    title="Status"
                    titleHidden
                    choices={[
                        { label: 'Active', value: 'Active' },
                        { label: 'Draft', value: 'Draft' },
                    ]}
                    selected={statusFilters}
                    onChange={handleStatusFilterChange}
                    allowMultiple
                />
            ),
            shortcut: true,
        },
        {
            key: 'scope',
            label: 'Scope',
            filter: (
                <ChoiceList
                    title="Scope"
                    titleHidden
                    choices={[
                        { label: 'Cart', value: 'Cart' },
                        { label: 'Collection', value: 'Collection' },
                        { label: 'Product', value: 'Product' },
                        { label: 'Variant', value: 'Variant' },
                        { label: 'Product <--> Product', value: 'Product <--> Product' },
                        { label: 'Variant <--> Variant', value: 'Variant <--> Variant' },
                        { label: 'Collection <--> Collection', value: 'Collection <--> Collection' },
                    ]}
                    selected={scopeFilters}
                    onChange={handleScopeFilterChange}
                    allowMultiple
                />
            ),
            shortcut: true,
        },
        {
            key: 'constraint',
            label: 'Constraint',
            filter: (
                <ChoiceList
                    title="Constraint"
                    titleHidden
                    choices={[
                        { label: 'Minimum', value: 'Minimum' },
                        { label: 'Maximum', value: 'Maximum' },
                        { label: 'Exact', value: 'Exact' },
                        { label: 'Range', value: 'Range' },
                        { label: 'Forbidden', value: 'Forbidden' },
                        { label: 'Required', value: 'Required' },
                        { label: 'Mutually Exclusive', value: 'Mutually Exclusive' },
                        { label: 'Required Together', value: 'Required Together' },
                        { label: 'Max Combined', value: 'Max Combined' },
                    ]}
                    selected={constraintFilters}
                    onChange={handleConstraintFilterChange}
                    allowMultiple
                />
            ),
            shortcut: true,
        },
        {
            key: 'measure',
            label: 'Measure',
            filter: (
                <ChoiceList
                    title="Measure"
                    titleHidden
                    choices={[
                        { label: 'Quantity', value: 'Quantity' },
                        { label: 'Amount', value: 'Amount' },
                        { label: 'Item Count', value: 'Item Count' },
                        { label: 'Presence', value: 'Presence' },
                    ]}
                    selected={measureFilters}
                    onChange={handleMeasureFilterChange}
                    allowMultiple
                />
            ),
            shortcut: true,
        },
    ];

    const headings = [
        { title: "Rule Name" },
        { title: "Status" },
        { title: "Scope" },
        { title: "Constraint" },
        { title: "Measure" },
        { title: "Condition" },
        { title: "Dimension" },
        { title: "Triggered", alignment: "end" },
        { title: "Blocked", alignment: "end" },
        { title: "Action" },
    ];

    const tabContent = () => {
        switch (selected) {
            case 0: // All Rules
                return (
                    <>
                        <div ref={addRuleButtonRef} style={{ padding: "16px", borderBottom: "1px solid var(--p-color-border)" }}>
                            <InlineStack align="space-between">
                                {availableProviders.length > 0 && (
                                    <Button
                                        variant="secondary"
                                        icon={<Icon source={MagicIcon} />}
                                        onClick={() => {
                                            setAiModalOpen(true);
                                            handleFetchAISuggestions();
                                        }}
                                    >
                                        AI Suggest Rules
                                    </Button>
                                )}
                                <Button
                                    variant="primary"
                                    onClick={() => {
                                        if (isActive && currentStep === TUTORIAL_STEPS.HIGHLIGHT_ADD_RULE) {
                                            goToStep(TUTORIAL_STEPS.RULE_NAME);
                                        }
                                        navigate("/app/rules/new");
                                    }}
                                >
                                    Add Rule
                                </Button>
                            </InlineStack>
                        </div>

                        {/* AI Suggestions Modal */}
                        <Modal
                            open={aiModalOpen}
                            onClose={() => setAiModalOpen(false)}
                            title="✨ AI Rule Suggestions"
                            size="large"
                        >
                            <Modal.Section>
                                <BlockStack gap="400">
                                    {/* Provider selector */}
                                    <InlineStack gap="300" blockAlign="center">
                                        <Text as="span" variant="bodyMd">AI Provider:</Text>
                                        <Select
                                            label=""
                                            labelHidden
                                            options={availableProviders.map(p => ({
                                                label: p === "openai" ? "OpenAI GPT" : "Google Gemini",
                                                value: p
                                            }))}
                                            value={aiProvider}
                                            onChange={(v) => setAiProvider(v)}
                                        />
                                        <Button
                                            variant="secondary"
                                            size="slim"
                                            onClick={handleFetchAISuggestions}
                                            disabled={aiLoading}
                                        >
                                            Refresh
                                        </Button>
                                    </InlineStack>

                                    {/* Loading state */}
                                    {aiLoading && (
                                        <Box padding="600">
                                            <InlineStack align="center" gap="300">
                                                <Spinner size="small" />
                                                <Text as="span">Generating suggestions with {aiProvider === "openai" ? "OpenAI" : "Gemini"}...</Text>
                                            </InlineStack>
                                        </Box>
                                    )}

                                    {/* Error state */}
                                    {aiError && (
                                        <Banner tone="critical">
                                            <p>{aiError}</p>
                                        </Banner>
                                    )}

                                    {/* Suggestions list */}
                                    {!aiLoading && !aiError && aiSuggestions.length > 0 && (
                                        <BlockStack gap="400">
                                            <Text as="p" tone="subdued">
                                                Based on your existing rules and e-commerce best practices, here are some recommended rules:
                                            </Text>
                                            {aiSuggestions.map((suggestion, idx) => (
                                                <Card key={idx}>
                                                    <BlockStack gap="300">
                                                        <InlineStack align="space-between" blockAlign="start">
                                                            <BlockStack gap="100">
                                                                <Text as="h3" variant="headingMd">{suggestion.name}</Text>
                                                                <Text as="p" variant="bodySm" tone="subdued">
                                                                    {suggestion.description}
                                                                </Text>
                                                            </BlockStack>
                                                            <Button
                                                                variant="primary"
                                                                size="slim"
                                                                onClick={() => handleCreateFromSuggestion(suggestion)}
                                                                loading={creatingRule === suggestion.name}
                                                                disabled={!!creatingRule}
                                                            >
                                                                Create Rule
                                                            </Button>
                                                        </InlineStack>
                                                        <InlineStack gap="200">
                                                            <Badge tone="info">{suggestion.scope}</Badge>
                                                            <Badge>{suggestion.constraint}</Badge>
                                                            <Badge tone="attention">{suggestion.measurement}</Badge>
                                                            {suggestion.measurementValue && (
                                                                <Badge tone="success">{`Value: ${suggestion.measurementValue}`}</Badge>
                                                            )}
                                                        </InlineStack>
                                                        <Box paddingBlockStart="200" borderBlockStartWidth="025" borderColor="border">
                                                            <Text as="p" variant="bodySm">
                                                                <Text as="span" fontWeight="semibold">Why this rule: </Text>
                                                                {suggestion.reasoning}
                                                            </Text>
                                                        </Box>
                                                        <Box background="bg-surface-secondary" padding="200" borderRadius="100">
                                                            <Text as="p" variant="bodySm" tone="subdued">
                                                                Error message: "{suggestion.errorMessageEn}"
                                                            </Text>
                                                        </Box>
                                                    </BlockStack>
                                                </Card>
                                            ))}
                                        </BlockStack>
                                    )}

                                    {/* Empty state */}
                                    {!aiLoading && !aiError && aiSuggestions.length === 0 && (
                                        <Box padding="600">
                                            <BlockStack gap="300" inlineAlign="center">
                                                <Text as="p" tone="subdued">No suggestions available. Click Refresh to generate new suggestions.</Text>
                                            </BlockStack>
                                        </Box>
                                    )}
                                </BlockStack>
                            </Modal.Section>
                        </Modal>

                        <IndexFilters
                            sortOptions={[
                                { label: 'Rule Name', value: 'name asc', directionLabel: 'Ascending' },
                                { label: 'Rule Name', value: 'name desc', directionLabel: 'Descending' },
                                { label: 'Status', value: 'status asc', directionLabel: 'Ascending' },
                                { label: 'Status', value: 'status desc', directionLabel: 'Descending' },
                                { label: 'Scope', value: 'scope asc', directionLabel: 'Ascending' },
                                { label: 'Scope', value: 'scope desc', directionLabel: 'Descending' },
                                { label: 'Constraint', value: 'constraint asc', directionLabel: 'Ascending' },
                                { label: 'Constraint', value: 'constraint desc', directionLabel: 'Descending' },
                            ]}
                            sortSelected={[`${headings[sortColumnIndex]?.title?.toLowerCase().replace(' ', '_') || 'name'} ${sortDirection === 'ascending' ? 'asc' : 'desc'}`]}
                            queryValue={queryValue}
                            queryPlaceholder="Search by rule name..."
                            onQueryChange={handleQueryValueChange}
                            onQueryClear={handleQueryClear}
                            onSort={(value) => {
                                const [field, direction] = value[0].split(' ');
                                const columnMap: { [key: string]: number } = {
                                    'rule': 0, 'name': 0, 'status': 1, 'scope': 2, 'constraint': 3,
                                };
                                const columnIndex = columnMap[field] || 0;
                                handleSort(columnIndex, direction === 'desc' ? 'descending' : 'ascending');
                            }}
                            tabs={[{ id: 'all', content: 'All Rules' }]}
                            selected={0}
                            onSelect={() => { }}
                            canCreateNewView={false}
                            filters={filters}
                            appliedFilters={appliedFilters}
                            onClearAll={handleFiltersClearAll}
                            mode={mode}
                            setMode={setMode}
                        />
                        <IndexTable
                            resourceName={rulesResourceName}
                            itemCount={sortedRules.length}
                            selectable={false}
                            sortColumnIndex={sortColumnIndex}
                            sortDirection={sortDirection}
                            onSort={handleSort}
                            sortToggleLabels={headings.reduce((acc, heading, index) => {
                                if (index < 9) { // all except Action
                                    acc[index] = {
                                        ascending: `${heading.title} ascending`,
                                        descending: `${heading.title} descending`,
                                    };
                                }
                                return acc;
                            }, {} as any)}
                            sortable={[true, true, true, true, true, true, true, true, true, false]}
                            headings={headings as any}
                        >
                            {sortedRules.map((rule, index) => (
                                <RuleRow
                                    key={rule.id}
                                    rule={rule}
                                    index={index}
                                    selected={selectedRules.includes(rule.id)}
                                    onDelete={(id: string) => setClientRules((prev) => prev.filter((r) => r.id !== id))}
                                    onUpdate={(id: string, newStatus: string) => setClientRules((prev) => prev.map((r) => r.id === id ? { ...r, status: newStatus } : r))}
                                />
                            ))}
                        </IndexTable>
                    </>
                );
            case 1: // Conflicts
                return (
                    <div style={{ padding: '16px' }}>
                        <BlockStack gap="400">
                            <Banner tone="warning">
                                <p>
                                    There are currently <strong>2 rules</strong> conflicting with
                                    each other.
                                </p>
                            </Banner>
                            <Text as="p">
                                Conflict between <b>Rule A</b> and <b>Rule B</b> detected on
                                Line Items.
                            </Text>
                            <Button>Resolve Conflicts</Button>
                        </BlockStack>
                    </div>
                );
            case 2: // Resolution History
                return (
                    <div style={{ padding: '16px' }}>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">
                                Recent Resolutions
                            </Text>
                            <BlockStack gap="200">
                                <Text as="p">
                                    <Text as="span" fontWeight="bold">
                                        Resolved:
                                    </Text>{" "}
                                    Rule A overrode Rule B (2 days ago)
                                </Text>
                                <Divider />
                                <Text as="p">
                                    <Text as="span" fontWeight="bold">
                                        Resolved:
                                    </Text>{" "}
                                    Priority adjusted for Discount Rule (5 days ago)
                                </Text>
                            </BlockStack>
                        </BlockStack>
                    </div>
                );
            case 3: // Validation (Rule Activity)
                // Filter rules with hits > 0
                const activeRulesInValidation = sortedRules.filter(r => r.triggered > 0);
                const totalHits = activeRulesInValidation.reduce((sum, r) => sum + r.triggered, 0);
                const mostActiveRule = activeRulesInValidation.sort((a, b) => b.triggered - a.triggered)[0];

                return (
                    <>
                        <div style={{ padding: '16px', borderBottom: '1px solid var(--p-color-border)' }}>
                            <BlockStack gap="400">
                                <Text as="h2" variant="headingMd">Rule Activity Dashboard</Text>
                                <InlineStack gap="400">
                                    <div style={{ flex: 1, padding: '12px', background: 'var(--p-color-bg-surface-secondary)', borderRadius: '8px' }}>
                                        <Text as="p" tone="subdued">Total Triggers</Text>
                                        <Text as="h3" variant="headingLg">{totalHits}</Text>
                                    </div>
                                    <div style={{ flex: 1, padding: '12px', background: 'var(--p-color-bg-surface-secondary)', borderRadius: '8px' }}>
                                        <Text as="p" tone="subdued">Active Rules (Hit)</Text>
                                        <Text as="h3" variant="headingLg">{activeRulesInValidation.length}</Text>
                                    </div>
                                    <div style={{ flex: 1, padding: '12px', background: 'var(--p-color-bg-surface-secondary)', borderRadius: '8px' }}>
                                        <Text as="p" tone="subdued">Top Rule</Text>
                                        <Text as="h3" variant="headingMd" truncate>{mostActiveRule?.name || '-'}</Text>
                                    </div>
                                </InlineStack>
                            </BlockStack>
                        </div>

                        {activeRulesInValidation.length === 0 ? (
                            <div style={{ padding: '32px', textAlign: 'center' }}>
                                <BlockStack gap="200" align="center">
                                    <Text as="p" tone="subdued">No rule activity recorded yet.</Text>
                                    <Text as="p" variant="bodySm" tone="subdued">
                                        Triggers will appear here once your rules are hit in the storefront.
                                    </Text>
                                </BlockStack>
                            </div>
                        ) : (
                            <IndexTable
                                resourceName={{ singular: 'rule', plural: 'rules' }}
                                itemCount={activeRulesInValidation.length}
                                headings={[
                                    { title: 'Rule Name' },
                                    { title: 'Total Hits' },
                                    { title: 'Last Triggered' },
                                    { title: 'Status' },
                                ]}
                                selectable={false}
                            >
                                {activeRulesInValidation.map((rule, index) => (
                                    <IndexTable.Row id={rule.id} key={rule.id} position={index}>
                                        <IndexTable.Cell>
                                            <Text variant="bodyMd" fontWeight="bold" as="span">{rule.name}</Text>
                                        </IndexTable.Cell>
                                        <IndexTable.Cell>
                                            <Badge tone="info">{rule.triggered}</Badge>
                                        </IndexTable.Cell>
                                        <IndexTable.Cell>
                                            <Text as="span" tone="subdued">{rule.lastTriggered}</Text>
                                        </IndexTable.Cell>
                                        <IndexTable.Cell>
                                            <Badge tone={rule.status === "Active" ? "success" : undefined}>{rule.status}</Badge>
                                        </IndexTable.Cell>
                                    </IndexTable.Row>
                                ))}
                            </IndexTable>
                        )}
                    </>
                );
            default:
                return null;
        }
    };


    return (
        <>
            <TutorialSpotlight
                active={isActive && currentStep === TUTORIAL_STEPS.HIGHLIGHT_ADD_RULE}
                targetRef={addRuleButtonRef}
            >
                <TutorialPopover
                    title="Create Your First Rule"
                    content="Click the 'Add Rule' button to start creating your first validation rule. We'll guide you through each step!"
                    onNext={() => {
                        console.log('[RulesPage] User clicked next in tutorial, navigating to new rule');
                        goToStep(TUTORIAL_STEPS.RULE_NAME);
                        navigate("/app/rules/new");
                    }}
                    onPrevious={() => {
                        console.log('[RulesPage] User clicked previous, going back to WELCOME');
                        goToStep(TUTORIAL_STEPS.WELCOME);
                    }}
                    stepInfo="Step 2 of 13"
                />
            </TutorialSpotlight>
            <SuccessModal />
            <Page title="Rules Manager" fullWidth>
                <Layout>
                    <Layout.Section>
                        <Card padding="0">
                            <Tabs tabs={tabs} selected={selected} onSelect={handleTabChange} fitted={false}>
                                {tabContent()}
                            </Tabs>
                        </Card>
                    </Layout.Section>
                </Layout>
            </Page>
        </>
    );
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
    await authenticate.admin(request);

    const prismaAny = prisma as any;
    const dbRules = await prismaAny.rule.findMany({ include: { targets: true, conditions: true } });

    const mapScope = (s: string) => {
        switch (s) {
            case 'cart': return 'Cart';
            case 'collection': return 'Collection';
            case 'product': return 'Product';
            case 'variant': return 'Variant';
            case 'product_product': return 'Product <--> Product';
            case 'variant_variant': return 'Variant <--> Variant';
            case 'collection_collection': return 'Collection <--> Collection';
            default: return s;
        }
    };

    const mapConstraint = (c: string) => {
        switch (c) {
            case 'min': return 'Minimum';
            case 'max': return 'Maximum';
            case 'exact': return 'Exact';
            case 'range': return 'Range';
            case 'forbidden': return 'Forbidden';
            case 'required': return 'Required';
            case 'mutually_exclusive': return 'Mutually Exclusive';
            case 'required_together': return 'Required Together';
            case 'max_combined': return 'Max Combined';
            default: return c;
        }
    };

    const mapMeasure = (m: string) => {
        switch (m) {
            case 'quantity': return 'Quantity';
            case 'monetary_amount': return 'Amount';
            case 'item_count': return 'Item Count';
            case 'presence': return 'Presence';
            default: return m;
        }
    };

    const rules = dbRules.map((r: any) => {
        const mv = r.measurementValue !== undefined && r.measurementValue !== null ? String(r.measurementValue) : "";
        const mvMax = r.measurementValueMax !== undefined && r.measurementValueMax !== null ? String(r.measurementValueMax) : "";

        const enforcements = [];
        if (r.enforcementAddToCart) enforcements.push('E1');
        if (r.enforcementCartUpdate) enforcements.push('E2');
        if (r.enforcementCheckout) enforcements.push('E3');
        if (r.enforcementPayment) enforcements.push('E4');

        return {
            id: r.id,
            name: r.name,
            status: (r.status ?? 'draft').charAt(0).toUpperCase() + (r.status ?? 'draft').slice(1),
            scope: mapScope(r.scope),
            constraint: mapConstraint(r.constraint),
            measure: r.constraint === 'range'
                ? `${mapMeasure(r.measurement)} ${mv} - ${mvMax}`
                : `${mapMeasure(r.measurement)} ${mv}`,
            condition: Array.isArray(r.conditions) && r.conditions.length > 0
                ? r.conditions.map((c: any) => `${c.attribute} ${c.operator} ${c.value}`)
                : [],
            dimension: enforcements,
            triggered: r.hits ?? 0,
            blocked: 0,
            lastTriggered: r.lastTriggered ? new Date(r.lastTriggered).toLocaleString() : '-',
        };
    });

    return { rules };
};

// Helper Components
function ConditionBadge({ condition }: { condition: string }) {
    // Parse condition string: "attribute operator value"
    // e.g. "region equals ind"
    const parts = condition.split(' ');
    const attribute = parts[0]?.toLowerCase() || '';
    const value = parts.slice(2).join(' ').toUpperCase(); // value is everything after operator

    let icon = '🏷️';
    let color: "info" | "success" | "warning" | "critical" | undefined = undefined;

    if (attribute.includes('region') || attribute.includes('country')) {
        icon = '🌍';
        color = 'info';
    } else if (attribute.includes('customer')) {
        icon = '👤';
        color = 'success';
    } else if (attribute.includes('currency') || attribute.includes('amount')) {
        icon = '💰';
        color = 'warning';
    } else if (attribute.includes('product') || attribute.includes('variant')) {
        icon = '📦';
    }

    // Format attribute: replace underscores with spaces, Title Case
    // e.g. shipping_method -> Shipping Method
    const displayAttr = attribute
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());

    return (
        <Badge tone={color}>
            {`${icon} ${displayAttr}: ${value}`}
        </Badge>
    );
}

function EnforcementIcon({ code }: { code: string }) {
    let icon = CartIcon;
    let label = "Unknown";

    switch (code) {
        case 'E1': icon = CartIcon; label = "Add to Cart"; break;
        case 'E2': icon = CartFilledIcon; label = "Cart Update"; break;
        case 'E3': icon = CreditCardIcon; label = "Checkout"; break;
        case 'E4': icon = MoneyIcon; label = "Payment"; break;
        default: break;
    }

    return (
        <Tooltip content={label} dismissOnMouseOut>
            <div style={{ padding: '4px', background: 'var(--p-color-bg-surface-secondary)', borderRadius: '4px', display: 'inline-flex' }}>
                <Icon source={icon} tone="base" />
            </div>
        </Tooltip>
    );
}

function RuleRow({
    rule,
    index,
    selected,
    onDelete,
    onUpdate,
}: {
    rule: any;
    index: number;
    selected: boolean;
    onDelete: (id: string) => void;
    onUpdate: (id: string, newStatus: string) => void;
}) {
    const navigate = useNavigate();
    const [active, setActive] = useState(false);
    const toggleActive = useCallback(() => setActive((active) => !active), []);

    const handleAction = async (action: string) => {
        if (action === "Edit") {
            navigate(`/app/rules/${rule.id}`);
            setActive(false);
            return;
        }

        if (action === "Duplicate") {
            try {
                const res = await fetch(`/api/rules/${rule.id}/duplicate`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        'Content-Type': 'application/json',
                    }
                });

                if (res.ok) {
                    const data = await res.json();
                    // Refresh the page to show the duplicated rule
                    window.location.reload();
                    // Or optionally navigate to edit the new rule:
                    // navigate(`/app/rules/${data.rule.id}`);
                } else {
                    const body = await res.json().catch(() => ({}));
                    alert(`Failed to duplicate rule: ${body?.error || res.statusText}`);
                }
            } catch (err) {
                console.error('duplicate request failed', err);
                alert('Failed to duplicate rule (network error)');
            }

            setActive(false);
            return;
        }

        if (action === "Delete") {
            const ok = window.confirm(`Delete rule "${rule.name}"? This action cannot be undone.`);
            if (!ok) {
                setActive(false);
                return;
            }

            try {
                const res = await fetch(`/api/rules/${rule.id}`, { method: 'DELETE', credentials: 'include' });
                if (res.ok) {
                    // remove from UI
                    onDelete(rule.id);
                } else {
                    const body = await res.json().catch(() => ({}));
                    alert(`Failed to delete rule: ${body?.error || res.statusText}`);
                }
            } catch (err) {
                console.error('delete request failed', err);
                alert('Failed to delete rule (network error)');
            }

            setActive(false);
            return;
        }

        if (action === "Toggle Status") {
            // API expects lowercase enum values (active/draft)
            // rule.status is Capitalized (Active/Draft) for display
            const targetStatus = rule.status === "Active" ? "draft" : "active";

            try {
                const res = await fetch(`/api/rules/${rule.id}`, {
                    method: 'PUT',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: targetStatus })
                });

                if (res.ok) {
                    // Update local state
                    // Convert back to Capitalized for display
                    const displayStatus = targetStatus.charAt(0).toUpperCase() + targetStatus.slice(1);
                    onUpdate(rule.id, displayStatus);
                } else {
                    const body = await res.json().catch(() => ({}));
                    alert(`Failed to update status: ${body?.error || res.statusText} ${body?.detail || ''}`);
                }
            } catch (err) {
                console.error('toggle status failed', err);
                alert('Failed to update status (network error)');
            }
            setActive(false);
            return;
        }

        console.log(`Action: ${action} on rule ${rule.name}`);
        setActive(false);
    };

    const actionActivator = (
        <Button
            onClick={toggleActive}
            variant="plain"
            icon={<Icon source={MenuHorizontalIcon} tone="base" />}
        />
    );

    const statusTone =
        rule.status === "Active" ? "success" :
            rule.status === "Testing" ? "attention" :
                rule.status === "Draft" ? "info" : undefined;

    const statusColor =
        rule.status === "Active" ? "var(--p-color-text-success)" :
            rule.status === "Testing" ? "var(--p-color-text-warning)" :
                "var(--p-color-text-subdued)";

    return (
        <IndexTable.Row id={rule.id} key={rule.id} selected={selected} position={index}>
            <IndexTable.Cell>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: statusColor,
                    }} />
                    <Text variant="bodyMd" fontWeight="bold" as="span">
                        {rule.name}
                    </Text>
                </div>
            </IndexTable.Cell>
            <IndexTable.Cell>
                <Badge tone={statusTone} progress={rule.status === "Active" ? "complete" : "partiallyComplete"}>
                    {rule.status}
                </Badge>
            </IndexTable.Cell>
            <IndexTable.Cell>{rule.scope}</IndexTable.Cell>
            <IndexTable.Cell>{rule.constraint}</IndexTable.Cell>
            <IndexTable.Cell>{rule.measure}</IndexTable.Cell>
            <IndexTable.Cell>
                {Array.isArray(rule.condition) && rule.condition.length > 0 ? (
                    <BlockStack gap="200">
                        {rule.condition.slice(0, 2).map((cond: string, idx: number) => (
                            <ConditionBadge key={idx} condition={cond} />
                        ))}
                        {rule.condition.length > 2 && (
                            <Tooltip
                                content={
                                    <BlockStack gap="200">
                                        {rule.condition.slice(2).map((cond: string, idx: number) => (
                                            <ConditionBadge key={`more-${idx}`} condition={cond} />
                                        ))}
                                    </BlockStack>
                                }
                            >
                                <div style={{ width: 'fit-content' }}>
                                    <Badge tone="info">{`+${rule.condition.length - 2} more`}</Badge>
                                </div>
                            </Tooltip>
                        )}
                    </BlockStack>
                ) : (
                    <Text as="span" tone="subdued">-</Text>
                )}
            </IndexTable.Cell>
            <IndexTable.Cell>
                {Array.isArray(rule.dimension) && rule.dimension.length > 0 ? (
                    <InlineStack gap="200">
                        {rule.dimension.map((code: string) => (
                            <EnforcementIcon key={code} code={code} />
                        ))}
                    </InlineStack>
                ) : (
                    <Text as="span" tone="subdued">-</Text>
                )}
            </IndexTable.Cell>
            <IndexTable.Cell>
                <div style={{ textAlign: 'right' }}>
                    {rule.triggered === 0 ? <Text as="span" tone="subdued">-</Text> : rule.triggered}
                </div>
            </IndexTable.Cell>
            <IndexTable.Cell>
                <div style={{ textAlign: 'right' }}>
                    {rule.blocked === 0 ? <Text as="span" tone="subdued">-</Text> : rule.blocked}
                </div>
            </IndexTable.Cell>
            <IndexTable.Cell>
                <Popover
                    active={active}
                    activator={actionActivator}
                    onClose={toggleActive}
                >
                    <ActionList
                        items={[
                            { content: "Edit", onAction: () => handleAction("Edit") },
                            {
                                content: "Duplicate",
                                onAction: () => handleAction("Duplicate"),
                            },
                            {
                                content:
                                    rule.status === "Active" ? "Deactivate" : "Activate",
                                onAction: () => handleAction("Toggle Status"),
                            },
                            {
                                content: "Delete",
                                destructive: true,
                                onAction: () => handleAction("Delete"),
                            },
                        ]}
                    />
                </Popover>
            </IndexTable.Cell>
        </IndexTable.Row>
    );
}

function Divider() {
    return (
        <div
            style={{
                borderBottom: "1px solid var(--p-color-border)",
                margin: "0.5rem 0",
            }}
        />
    );
}
