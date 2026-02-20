import {
    Page,
    Layout,
    Card,
    Text,
    BlockStack,
    Button,
    IndexTable,
    TextField,
    InlineStack,
    Badge,
    Banner,
    List,
    Box,
    Divider,
    ChoiceList,
    Select,
    Icon,
    InlineGrid,
    ResourceList,
    ResourceItem,
    EmptyState,
    Avatar,
    LegacyCard,
    Tooltip
} from "@shopify/polaris";
import { XIcon, SearchIcon, DeleteIcon, CartIcon, ProductIcon, ArchiveIcon, PlusIcon, CheckIcon } from "@shopify/polaris-icons";
import { useState, useCallback } from "react";
import { useLoaderData, useFetcher } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { validateRule } from "../utils/evaluator";

// Loader to fetch active/testing rules
export const loader = async ({ request }: any) => {
    const { admin } = await authenticate.admin(request);
    const rules = await prisma.rule.findMany({
        include: { targets: true }
    });

    // Serialize Decimals to Numbers to avoid client-side issues
    const safeRules = rules.map((r: any) => ({
        ...r,
        measurementValue: r.measurementValue ? Number(r.measurementValue) : null,
        measurementValueMax: r.measurementValueMax ? Number(r.measurementValueMax) : null,
    }));

    return { rules: safeRules };
};

export default function Simulator() {
    const { rules } = useLoaderData() as any;
    const fetcher = useFetcher();

    // Mock Cart State
    const [cartLines, setCartLines] = useState<any[]>([
        { id: "1", title: "T-Shirt", quantity: 1, price: 20.0, productId: "prod_1", variantId: "var_1" }
    ]);
    const [newItem, setNewItem] = useState<{ title: string, price: number, quantity: number, groupId?: number }>({ title: "New Item", price: 10, quantity: 1, groupId: undefined });
    const [simulationResults, setSimulationResults] = useState<any[] | null>(null);
    const [country, setCountry] = useState("US");
    const [currency, setCurrency] = useState("USD");
    const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>(rules.filter((r: any) => r.status === 'active' || r.status === 'testing').map((r: any) => r.id));

    // Filters
    const [searchText, setSearchText] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [scopeFilter, setScopeFilter] = useState("all");

    // Helper functions for bulk selection
    const selectAllActive = useCallback(() => {
        const activeRules = rules.filter((r: any) => r.status === 'active').map((r: any) => r.id);
        setSelectedRuleIds(prev => [...new Set([...prev, ...activeRules])]);
    }, [rules]);

    const selectAllTesting = useCallback(() => {
        const testingRules = rules.filter((r: any) => r.status === 'testing').map((r: any) => r.id);
        setSelectedRuleIds(prev => [...new Set([...prev, ...testingRules])]);
    }, [rules]);

    const selectAllRules = useCallback(() => {
        setSelectedRuleIds(rules.map((r: any) => r.id));
    }, [rules]);

    // Filter Logic
    const filteredAvailableRules = rules
        .filter((r: any) => !selectedRuleIds.includes(r.id))
        .filter((r: any) => {
            const matchesSearch = r.name.toLowerCase().includes(searchText.toLowerCase());
            const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
            const matchesScope = scopeFilter === 'all' || r.scope === scopeFilter;
            return matchesSearch && matchesStatus && matchesScope;
        });

    // Add Item to Mock Cart
    const handleAddItem = () => {
        const id = Math.random().toString(36).substr(2, 9);
        setCartLines([...cartLines, {
            id,
            title: newItem.title,
            quantity: Number(newItem.quantity),
            price: Number(newItem.price),
            productId: `prod_${id}`, // Mock ID
            variantId: `var_${id}`,   // Mock ID
            groupId: newItem.groupId
        }]);
    };

    // Remove Item
    const handleRemoveItem = (id: string) => {
        setCartLines(cartLines.filter(l => l.id !== id));
    };

    // RUN SIMULATION
    const runSimulation = () => {
        const results: any[] = [];
        const trackedRuleIds: string[] = [];

        // Prepare Context
        const context = {
            cartLines: cartLines,
            country: country,
            currency: currency,
            customerType: "Guest"
        };


        const rulesToRun = rules.filter((rule: any) => selectedRuleIds.includes(rule.id));

        rulesToRun.forEach((rule: any) => {
            // Use shared validator
            const result = validateRule(rule, context);
            results.push({
                ruleName: rule.name,
                ...result
            });

            if (!result.valid) {
                trackedRuleIds.push(rule.id);
            }
        });

        setSimulationResults(results);

        // Track Hits in Analytics (Optional)
        trackedRuleIds.forEach(id => {
            fetcher.submit({ ruleId: id }, { method: "POST", action: "/api/analytics/track" });
        });
    };

    return (
        <Page title="Simulator" fullWidth>
            <InlineGrid columns={['twoThirds', 'oneThird']} gap="400">
                <BlockStack gap="500">
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">Mock User Context</Text>
                            <InlineStack gap="300">
                                <TextField label="Country Code" value={country} onChange={setCountry} autoComplete="on" helpText="e.g. US, SG, ID" />
                                <TextField label="Currency" value={currency} onChange={setCurrency} autoComplete="on" helpText="e.g. USD, SGD" />
                            </InlineStack>
                        </BlockStack>
                    </Card>
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">Mock Shopping Cart</Text>
                            <Text as="p" tone="subdued">Add items to simulate a customer's cart.</Text>

                            <IndexTable
                                resourceName={{ singular: "item", plural: "items" }}
                                itemCount={cartLines.length}
                                headings={[
                                    { title: "Product" },
                                    { title: "Price" },
                                    { title: "Quantity" },
                                    { title: "Action" },
                                ]}
                            >
                                {cartLines.map((line, index) => (
                                    <IndexTable.Row key={line.id} id={line.id} position={index}>
                                        <IndexTable.Cell>{line.title}</IndexTable.Cell>
                                        <IndexTable.Cell>${line.price}</IndexTable.Cell>
                                        <IndexTable.Cell>{line.quantity}</IndexTable.Cell>
                                        <IndexTable.Cell>
                                            <Button size="slim" tone="critical" onClick={() => handleRemoveItem(line.id)}>Remove</Button>
                                        </IndexTable.Cell>
                                    </IndexTable.Row>
                                ))}
                            </IndexTable>

                            <Divider />
                            <Text as="h3" variant="headingSm">Add Custom Item</Text>
                            <InlineStack gap="300" align="start">
                                <TextField label="Name" value={newItem.title} onChange={(v) => setNewItem({ ...newItem, title: v })} autoComplete="off" />
                                <TextField label="Price" type="number" value={String(newItem.price)} onChange={(v) => setNewItem({ ...newItem, price: Number(v) })} autoComplete="off" />
                                <TextField label="Qty" type="number" value={String(newItem.quantity)} onChange={(v) => setNewItem({ ...newItem, quantity: Number(v) })} autoComplete="off" />
                                <TextField label="Group ID (Simulation)" type="number" value={String(newItem.groupId || "")} onChange={(v) => setNewItem({ ...newItem, groupId: v ? Number(v) : undefined })} autoComplete="off" helpText="1 or 2 to match Rule Group" />
                                <Box paddingBlockStart="600">
                                    <Button onClick={handleAddItem}>Add to Cart</Button>
                                </Box>
                            </InlineStack>

                        </BlockStack>
                    </Card>

                    <Card>
                        <BlockStack gap="400">
                            <InlineStack align="space-between">
                                <Text as="h2" variant="headingMd">Simulation & Validation</Text>
                                <Button variant="primary" onClick={runSimulation}>Run Validation</Button>
                            </InlineStack>

                            {simulationResults && (() => {
                                const blocked = simulationResults.filter(r => !r.valid);
                                const skipped = simulationResults.filter(r => r.valid && r.skipped);
                                const passed = simulationResults.filter(r => r.valid && !r.skipped);

                                return (
                                    <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                                        <BlockStack gap="400">
                                            {blocked.length > 0 && (
                                                <Banner tone="critical" title={`Blocked by ${blocked.length} Rule(s)`}>
                                                    <List>
                                                        {blocked.map((err, i) => (
                                                            <List.Item key={i}>
                                                                <Text as="span" fontWeight="bold">{err.ruleName}</Text>: {err.message}
                                                                <Text as="span" tone="subdued"> ({err.debugInfo})</Text>
                                                            </List.Item>
                                                        ))}
                                                    </List>
                                                </Banner>
                                            )}
                                            {skipped.length > 0 && (
                                                <Banner tone="info" title={`Skipped ${skipped.length} Rule(s)`}>
                                                    <List>
                                                        {skipped.map((res, i) => (
                                                            <List.Item key={i}>
                                                                <Text as="span" fontWeight="bold">{res.ruleName}</Text>: {res.skipReason}
                                                            </List.Item>
                                                        ))}
                                                    </List>
                                                </Banner>
                                            )}
                                            {passed.length > 0 && (
                                                <Banner tone="success" title={`Passed ${passed.length} Rule(s)`}>
                                                    <List>
                                                        {passed.map((res, i) => (
                                                            <List.Item key={i}>
                                                                <Text as="span" fontWeight="bold">{res.ruleName}</Text>
                                                                <Text as="span" tone="subdued"> - {res.debugInfo}</Text>
                                                            </List.Item>
                                                        ))}
                                                    </List>
                                                </Banner>
                                            )}
                                            {blocked.length === 0 && skipped.length === 0 && passed.length === 0 && (
                                                <Text as="p" tone="subdued">No rules run.</Text>
                                            )}
                                        </BlockStack>
                                    </Box>
                                );
                            })()}
                        </BlockStack>
                    </Card>
                </BlockStack>

                <BlockStack gap="400">
                    <Card>
                        <BlockStack gap="400">
                            <InlineStack align="space-between">
                                <Text as="h2" variant="headingMd">Selected Rules ({rules.filter((r: any) => selectedRuleIds.includes(r.id)).length})</Text>
                                <InlineStack gap="200">
                                    <Button size="slim" onClick={selectAllActive} icon={CheckIcon}>
                                        All Active
                                    </Button>
                                    <Button size="slim" onClick={selectAllTesting}>
                                        All Testing
                                    </Button>
                                    <Button size="slim" onClick={selectAllRules}>
                                        Select All
                                    </Button>
                                    <Button size="slim" tone="critical" onClick={() => setSelectedRuleIds([])} disabled={selectedRuleIds.length === 0}>Clear</Button>
                                </InlineStack>
                            </InlineStack>

                            {/* Quick Stats */}
                            <Box padding="300" background="bg-surface-secondary" borderRadius="200">
                                <InlineStack gap="400" blockAlign="center" wrap={false}>
                                    <InlineStack gap="200" blockAlign="center">
                                        <Badge tone="success">Active: {rules.filter((r: any) => r.status === 'active' && selectedRuleIds.includes(r.id)).length}</Badge>
                                        <Badge tone="attention">Testing: {rules.filter((r: any) => r.status === 'testing' && selectedRuleIds.includes(r.id)).length}</Badge>
                                        <Badge>Draft: {rules.filter((r: any) => r.status === 'draft' && selectedRuleIds.includes(r.id)).length}</Badge>
                                    </InlineStack>
                                    <Text as="span" variant="bodySm" tone="subdued">
                                        {selectedRuleIds.length} of {rules.length} rules selected
                                    </Text>
                                </InlineStack>
                            </Box>

                            {rules.filter((r: any) => selectedRuleIds.includes(r.id)).length === 0 ? (
                                <EmptyState
                                    heading="No rules selected"
                                    image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                                    fullWidth
                                >
                                    <p>Select rules from the list below to start simulation.</p>
                                </EmptyState>
                            ) : (
                                <div style={{ maxHeight: "300px", overflowY: "auto" }}>
                                    <ResourceList
                                        resourceName={{ singular: 'rule', plural: 'rules' }}
                                        items={rules.filter((r: any) => selectedRuleIds.includes(r.id))}
                                        renderItem={(rule: any) => {
                                            return (
                                                <ResourceItem
                                                    id={rule.id}
                                                    onClick={() => { }}
                                                    media={
                                                        <Box padding="200" background="bg-surface-secondary" borderRadius="100">
                                                            <Icon source={rule.scope === 'cart' ? CartIcon : ProductIcon} tone="subdued" />
                                                        </Box>
                                                    }
                                                >
                                                    <InlineStack align="space-between" blockAlign="center">
                                                        <BlockStack>
                                                            <Text as="span" fontWeight="bold">{rule.name}</Text>
                                                            <Text as="span" tone="subdued" variant="bodySm">
                                                                {rule.constraint} {rule.measurement} {rule.measurementValue}
                                                            </Text>
                                                        </BlockStack>
                                                        <div onClick={(e) => e.stopPropagation()}>
                                                            <Button
                                                                icon={DeleteIcon}
                                                                variant="plain"
                                                                tone="critical"
                                                                onClick={() => {
                                                                    setSelectedRuleIds(prev => prev.filter(id => id !== rule.id));
                                                                }}
                                                                accessibilityLabel="Remove"
                                                            />
                                                        </div>
                                                    </InlineStack>
                                                </ResourceItem>
                                            );
                                        }}
                                    />
                                </div>
                            )}
                        </BlockStack>
                    </Card>

                    <Card>
                        <BlockStack gap="400">
                            <BlockStack gap="200">
                                <InlineStack align="space-between">
                                    <Text as="h2" variant="headingMd">Available Rules</Text>
                                    <Button
                                        size="slim"
                                        onClick={() => setSelectedRuleIds(prev => [...new Set([...prev, ...filteredAvailableRules.map((r: any) => r.id)])])}
                                        disabled={filteredAvailableRules.length === 0}
                                        icon={PlusIcon}
                                    >
                                        Add All ({filteredAvailableRules.length})
                                    </Button>
                                </InlineStack>
                            </BlockStack>

                            {/* Consolidated Search & Filter Bar */}
                            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '12px' }}>
                                <TextField
                                    label="Search"
                                    value={searchText}
                                    onChange={setSearchText}
                                    autoComplete="off"
                                    prefix={<Icon source={SearchIcon} />}
                                    placeholder="Search rules..."
                                    labelHidden
                                />
                                <Select
                                    label="Status"
                                    options={[
                                        { label: 'All Status', value: 'all' },
                                        { label: 'Active', value: 'active' },
                                        { label: 'Testing', value: 'testing' },
                                        { label: 'Draft', value: 'draft' },
                                    ]}
                                    value={statusFilter}
                                    onChange={setStatusFilter}
                                    labelHidden
                                />
                                <Select
                                    label="Scope"
                                    options={[
                                        { label: 'All Scopes', value: 'all' },
                                        { label: 'Cart', value: 'cart' },
                                        { label: 'Product', value: 'product' },
                                        { label: 'Collection', value: 'collection' },
                                        { label: 'Variant', value: 'variant' },
                                    ]}
                                    value={scopeFilter}
                                    onChange={setScopeFilter}
                                    labelHidden
                                />
                            </div>

                            <Box>
                                <ResourceList
                                    resourceName={{ singular: 'rule', plural: 'rules' }}
                                    items={filteredAvailableRules}
                                    emptyState={
                                        <EmptyState
                                            heading="No rules found"
                                            image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                                        >
                                            <p>Try changing your search or filters.</p>
                                        </EmptyState>
                                    }
                                    renderItem={(rule: any) => {
                                        const isSelected = selectedRuleIds.includes(rule.id); // Should not happen given filter logic, but safe check
                                        return (
                                            <ResourceItem
                                                id={rule.id}
                                                onClick={() => {
                                                    setSelectedRuleIds(prev => prev.includes(rule.id) ? prev : [...prev, rule.id]);
                                                }}
                                                media={
                                                    <Box padding="200" background="bg-surface-secondary" borderRadius="100">
                                                        <Icon source={rule.scope === 'cart' ? CartIcon : ProductIcon} tone="subdued" />
                                                    </Box>
                                                }
                                                accessibilityLabel={`View details for ${rule.name}`}
                                            >
                                                <InlineStack align="space-between" blockAlign="center">
                                                    <BlockStack gap="050">
                                                        <InlineStack gap="200" blockAlign="center">
                                                            <Text as="span" fontWeight="bold">{rule.name}</Text>
                                                            <Badge tone={rule.status === 'active' ? 'success' : rule.status === 'testing' ? 'attention' : 'critical'} size="small">
                                                                {rule.status}
                                                            </Badge>
                                                        </InlineStack>
                                                        <Text as="span" tone="subdued" variant="bodySm">
                                                            {rule.constraint} {rule.measurement} {rule.measurementValue}
                                                        </Text>
                                                    </BlockStack>
                                                    <div onClick={(e) => e.stopPropagation()}>
                                                        <Button
                                                            icon={PlusIcon}
                                                            variant="plain"
                                                            onClick={() => {
                                                                setSelectedRuleIds(prev => prev.includes(rule.id) ? prev : [...prev, rule.id]);
                                                            }}
                                                        />
                                                    </div>
                                                </InlineStack>
                                            </ResourceItem>
                                        );
                                    }}
                                />
                            </Box>
                        </BlockStack>
                    </Card>
                </BlockStack>

            </InlineGrid>
        </Page>
    );
}
