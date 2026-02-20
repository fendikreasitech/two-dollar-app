import {
    Page,
    Layout,
    Card,
    Text,
    BlockStack,
    InlineGrid,
    Divider,
    Icon,
    InlineStack,
    CalloutCard,
    IndexTable,
    Badge,
    useIndexResourceState,
    Button,
    Modal,
    Select,
    TextField
} from "@shopify/polaris";
import { ChartLineIcon, CashDollarIcon, AlertCircleIcon, CheckCircleIcon } from "@shopify/polaris-icons";
import { DashboardStatCard } from "../components/DashboardStatCard";
// FIXED: Use react-router imports instead of @remix-run/*
import { useLoaderData, useSubmit } from "react-router";
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);

    // AUTO-CONFIG: Save App URL to Metafields for Extension to use
    // This solves the issue where App Proxy might be broken or unconfigured in Dev.
    const url = new URL(request.url);
    const appUrl = `${url.protocol}//${url.host}`;

    // Get Shop ID for OwnerId
    const shopQuery = await admin.graphql(`query { shop { id } }`);
    const shopData = await shopQuery.json();
    const shopId = shopData.data.shop.id;

    // Save Settings
    await admin.graphql(
        `#graphql
        mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
                userErrors { field message }
            }
        }`,
        {
            variables: {
                metafields: [
                    {
                        namespace: "dua_dollar",
                        key: "settings",
                        type: "json",
                        value: JSON.stringify({ appUrl }),
                        ownerId: shopId
                    }
                ]
            }
        }
    );

    // Fetch stats from DB
    const rules = await (prisma.rule as any).findMany();

    const totalValidations = rules.reduce((acc: any, rule: any) => acc + (rule.hits || 0), 0);
    const activeRules = rules.filter((r: any) => r.status === "active").length;
    const trialRules = rules.filter((r: any) => r.status === "testing").length; // Assuming 'testing' maps to Trial

    // Find Best Candidate for Insight (Testing rule with most hits)
    const bestCandidate = await (prisma.rule as any).findFirst({
        where: { status: "testing" },
        orderBy: { hits: "desc" }
    });

    // Leaderboard (Top rules by hits)
    const leaderboard = await (prisma.rule as any).findMany({
        orderBy: { hits: "desc" },
        take: 10
    });

    // Analytics Chart Data (Last 7 Days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    let chartData: any[] = [];
    let thirtyDaysData: any[] = [];

    try {
        const events = await (prisma as any).analyticsEvent.findMany({
            where: {
                timestamp: {
                    gte: sevenDaysAgo
                }
            }
        });

        // Group by Date (YYYY-MM-DD or Short Day Name)
        const grouped = events.reduce((acc: any, curr: any) => {
            const date = new Date(curr.timestamp).toLocaleDateString('en-US', { weekday: 'short' });
            acc[date] = (acc[date] || 0) + 1;
            return acc;
        }, {});

        // Format for Recharts
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        // Reorder to match current week sequence if needed, or just map simply.
        // Let's just map the last 7 days keys.
        const today = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const dateKey = d.toLocaleDateString('en-US', { weekday: 'short' });
            chartData.push({
                name: dateKey,
                hits: grouped[dateKey] || 0
            });
        }

    } catch (e) {
        console.warn("Analytics table might not exist yet", e);
        // Fallback or empty chart if table missing
    }

    // Analytics Data for Past 30 Days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    try {
        const events30 = await (prisma as any).analyticsEvent.findMany({
            where: {
                timestamp: {
                    gte: thirtyDaysAgo
                }
            }
        });

        // Group by Week or Day
        const grouped30 = events30.reduce((acc: any, curr: any) => {
            const date = new Date(curr.timestamp);
            const dateKey = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            acc[dateKey] = (acc[dateKey] || 0) + 1;
            return acc;
        }, {});

        const today = new Date();
        for (let i = 29; i >= 0; i--) {
            const d = new Date();
            d.setDate(today.getDate() - i);
            const dateKey = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            thirtyDaysData.push({
                name: dateKey,
                hits: grouped30[dateKey] || 0
            });
        }
    } catch (e) {
        console.warn("Error fetching 30 days data", e);
    }

    return {
        stats: {
            totalValidations,
            activeRules,
            trialRules
        },
        bestCandidate,
        leaderboard,
        chartData,
        thirtyDaysData
    };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const formData = await request.formData();
    const ruleId = formData.get("ruleId");
    const actionType = formData.get("actionType");

    if (ruleId) {
        if (actionType === "activate") {
            await prisma.rule.update({
                where: { id: String(ruleId) },
                data: { status: "active" }
            });
        } else if (actionType === "deactivate") {
            await prisma.rule.update({
                where: { id: String(ruleId) },
                data: { status: "testing" } // Fallback to testing/trial mode
            });
        }
    }

    return { success: true };
};

export default function Dashboard() {
    const { stats, bestCandidate, leaderboard, chartData, thirtyDaysData } = useLoaderData<typeof loader>();
    const submit = useSubmit();

    // Modal state for status toggle
    const [modalOpen, setModalOpen] = useState(false);
    const [pendingRuleId, setPendingRuleId] = useState<string | null>(null);

    // Validation trend period selection
    const [trendPeriod, setTrendPeriod] = useState<'7days' | '30days' | 'month' | 'year' | 'custom'>('7days');
    const [selectedMonth, setSelectedMonth] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'));
    const [selectedYear, setSelectedYear] = useState<string>(String(new Date().getFullYear()));
    const [customDateStart, setCustomDateStart] = useState<string>(() => {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        return d.toISOString().split('T')[0];
    });
    const [customDateEnd, setCustomDateEnd] = useState<string>(new Date().toISOString().split('T')[0]);

    const handleActivateRule = () => {
        if (bestCandidate) {
            submit({ actionType: "activate", ruleId: bestCandidate.id }, { method: "post" });
        }
    };

    const handleStatusToggle = (id: string, currentStatus: string) => {
        if (currentStatus !== "active") {
            // Opening modal for confirmation when switching to Active
            setPendingRuleId(id);
            setModalOpen(true);
        } else {
            // Direct toggle off (Active -> Draft/Testing)
            // For simplicity, toggling off goes to "testing" or "draft". Let's assume "testing" as safe fallback or "draft".
            // Implementation detail: toggle usually implies 2 states. If active, go to inactive/draft.
            // Let's set to 'testing' as it's the "simulated" state often used here.
            submit({ actionType: "deactivate", ruleId: id }, { method: "post" });
        }
    };

    const confirmActivate = () => {
        if (pendingRuleId) {
            submit({ actionType: "activate", ruleId: pendingRuleId }, { method: "post" });
        }
        setModalOpen(false);
        setPendingRuleId(null);
    };

    // Get current chart data based on selected period
    const getCurrentChartData = () => {
        if (trendPeriod === '30days') {
            return thirtyDaysData;
        }
        return chartData;
    };

    // Get trend title based on period
    const getTrendTitle = () => {
        switch (trendPeriod) {
            case '7days':
                return 'Validation Trends (Last 7 Days)';
            case '30days':
                return 'Validation Trends (Past 30 Days)';
            case 'month':
                const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                return `Validation Trends (${monthNames[parseInt(selectedMonth) - 1]} ${selectedYear})`;
            case 'year':
                return `Validation Trends (${selectedYear})`;
            case 'custom':
                if (customDateStart && customDateEnd) {
                    const startDate = new Date(customDateStart).toLocaleDateString();
                    const endDate = new Date(customDateEnd).toLocaleDateString();
                    return `Validation Trends (${startDate} - ${endDate})`;
                }
                return 'Validation Trends (Custom Period)';
            default:
                return 'Validation Trends';
        }
    };


    const resourceName = {
        singular: 'rule',
        plural: 'rules',
    };

    const rowMarkup = leaderboard.map(
        ({ id, name, status, hits, lastTriggered }: any, index: number) => {
            const isActive = status === 'active';

            return (
                <IndexTable.Row
                    id={id}
                    key={id}
                    position={index}
                    tone={isActive ? "success" : undefined}
                >
                    <IndexTable.Cell>
                        <Text variant="bodyMd" fontWeight="bold" as="span">
                            {name}
                        </Text>
                    </IndexTable.Cell>
                    <IndexTable.Cell>
                        <div
                            style={{ display: 'flex', justifyContent: 'center' }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <Button
                                size="micro"
                                variant={isActive ? "primary" : "secondary"}
                                tone={isActive ? "success" : undefined}
                                onClick={() => handleStatusToggle(id, status)}
                            >
                                {isActive ? "Active" : "Trial"}
                            </Button>
                        </div>
                    </IndexTable.Cell>
                    <IndexTable.Cell>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                            <div style={{ opacity: 0.6 }}>
                                <Icon source={isActive ? CheckCircleIcon : AlertCircleIcon} tone={isActive ? "success" : "subdued"} />
                            </div>
                            <Text as="span" variant="bodyMd" fontWeight="semibold">{hits || 0}</Text>
                        </div>
                    </IndexTable.Cell>
                    <IndexTable.Cell>
                        <div style={{ textAlign: 'right' }}>
                            {lastTriggered ? new Date(lastTriggered).toLocaleTimeString() : "-"}
                        </div>
                    </IndexTable.Cell>
                </IndexTable.Row>
            );
        },
    );

    return (
        <Page title="Dashboard" fullWidth>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title="Activate Rule?"
                primaryAction={{
                    content: 'Activate',
                    onAction: confirmActivate,
                }}
                secondaryActions={[
                    {
                        content: 'Cancel',
                        onAction: () => setModalOpen(false),
                    },
                ]}
            >
                <Modal.Section>
                    <Text as="p">
                        Are you sure you want to change this rule status to <strong>Active</strong>?
                        The rule will be applied immediately to your store checkout.
                    </Text>
                </Modal.Section>
            </Modal>

            <BlockStack gap="500">
                {bestCandidate && (
                    <Layout>
                        <Layout.Section>
                            <CalloutCard
                                title={`Rule "${bestCandidate.name}" is highly effective!`}
                                illustration="https://cdn.shopify.com/s/assets/admin/checkout/settings-customizecart-727f302ebcc98e826477e625a528574d6c62451f2A.svg"
                                primaryAction={{
                                    content: 'Activate Now',
                                    onAction: handleActivateRule,
                                }}
                            >
                                <p>
                                    This rule has been triggered <b>{bestCandidate.hits} times</b> in simulation mode.
                                    Activate it now to protect your store from invalid orders.
                                </p>
                            </CalloutCard>
                        </Layout.Section>
                    </Layout>
                )}

                <Layout>
                    <Layout.Section>
                        <Card>
                            <BlockStack gap="400">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                                    <Text as="h2" variant="headingMd">{getTrendTitle()}</Text>
                                    <InlineStack gap="200">
                                        <Select
                                            label="Period"
                                            options={[
                                                { label: 'Last 7 Days', value: '7days' },
                                                { label: 'Past 30 Days', value: '30days' },
                                                { label: 'By Month', value: 'month' },
                                                { label: 'By Year', value: 'year' },
                                                { label: 'Custom Period', value: 'custom' },
                                            ]}
                                            value={trendPeriod}
                                            onChange={(value) => setTrendPeriod(value as any)}
                                        />
                                        {trendPeriod === 'month' && (
                                            <>
                                                <Select
                                                    label="Month"
                                                    options={[
                                                        { label: 'January', value: '01' },
                                                        { label: 'February', value: '02' },
                                                        { label: 'March', value: '03' },
                                                        { label: 'April', value: '04' },
                                                        { label: 'May', value: '05' },
                                                        { label: 'June', value: '06' },
                                                        { label: 'July', value: '07' },
                                                        { label: 'August', value: '08' },
                                                        { label: 'September', value: '09' },
                                                        { label: 'October', value: '10' },
                                                        { label: 'November', value: '11' },
                                                        { label: 'December', value: '12' },
                                                    ]}
                                                    value={selectedMonth}
                                                    onChange={(value) => setSelectedMonth(value)}
                                                />
                                                <Select
                                                    label="Year"
                                                    options={Array.from({ length: 5 }, (_, i) => {
                                                        const year = new Date().getFullYear() - i;
                                                        return { label: String(year), value: String(year) };
                                                    })}
                                                    value={selectedYear}
                                                    onChange={(value) => setSelectedYear(value)}
                                                />
                                            </>
                                        )}
                                        {trendPeriod === 'year' && (
                                            <Select
                                                label="Year"
                                                options={Array.from({ length: 5 }, (_, i) => {
                                                    const year = new Date().getFullYear() - i;
                                                    return { label: String(year), value: String(year) };
                                                })}
                                                value={selectedYear}
                                                onChange={(value) => setSelectedYear(value)}
                                            />
                                        )}
                                        {trendPeriod === 'custom' && (
                                            <BlockStack gap="200">
                                                <InlineStack gap="200" wrap={false}>
                                                    <TextField
                                                        type="date"
                                                        label="From Date"
                                                        value={customDateStart}
                                                        onChange={(value) => setCustomDateStart(value)}
                                                        autoComplete="off"
                                                    />
                                                    <TextField
                                                        type="date"
                                                        label="To Date"
                                                        value={customDateEnd}
                                                        onChange={(value) => setCustomDateEnd(value)}
                                                        autoComplete="off"
                                                    />
                                                </InlineStack>
                                            </BlockStack>
                                        )}
                                    </InlineStack>
                                </div>
                                <div style={{ height: '300px', width: '100%' }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart
                                            data={getCurrentChartData() || []}
                                            margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="name" />
                                            <YAxis allowDecimals={false} />
                                            <Tooltip />
                                            <Line type="monotone" dataKey="hits" stroke="#008060" strokeWidth={2} activeDot={{ r: 8 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </BlockStack>
                        </Card>
                    </Layout.Section>
                    <Layout.Section>
                        <InlineGrid columns={{ xs: 1, sm: 2, md: 3 }} gap="400">
                            <DashboardStatCard
                                title="Total Validations"
                                value={stats.totalValidations.toLocaleString()}
                                description="All time triggers"
                                icon={ChartLineIcon}
                                trend="+12% today"
                            />
                            <DashboardStatCard
                                title="Active Rules"
                                value={stats.activeRules.toString()}
                                description="Blocking checkout"
                                icon={CheckCircleIcon}
                                descriptionTone="success"
                            />
                            <DashboardStatCard
                                title="Trial Rules"
                                value={stats.trialRules.toString()}
                                description="Simulation mode"
                                icon={AlertCircleIcon}
                            />
                        </InlineGrid>
                    </Layout.Section>
                </Layout>

                <Layout>
                    <Layout.Section>
                        <Card padding="0">
                            <BlockStack gap="400">
                                <div style={{ padding: '16px 16px 0 16px' }}>
                                    <Text as="h2" variant="headingMd">
                                        Rule Performance Leaderboard
                                    </Text>
                                    <Text as="p" tone="subdued">
                                        Track your rule performance based on total hits.
                                    </Text>
                                </div>
                                <IndexTable
                                    resourceName={resourceName}
                                    itemCount={leaderboard.length}
                                    headings={[
                                        { title: 'Rule Name' },
                                        { title: 'Status', alignment: 'center' },
                                        { title: 'Total Hits', alignment: 'end' },
                                        { title: 'Last Triggered', alignment: 'end' },
                                    ]}
                                    selectable={false}
                                >
                                    {rowMarkup}
                                </IndexTable>
                            </BlockStack>
                        </Card>
                    </Layout.Section>
                </Layout>
            </BlockStack>
        </Page>
    );
}
