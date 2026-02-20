import { Page, Layout, Card, Text, BlockStack, SkeletonBodyText, InlineGrid, Box, Badge, DataTable } from "@shopify/polaris";
import { useState, useEffect } from "react";
import { useLoaderData } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    BarChart,
    Bar,
} from "recharts";

// Loader to fetch real analytics data
export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { session } = await authenticate.admin(request);
    const shop = session.shop;

    // Get date range (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Fetch analytics events with rule info
    const events = await prisma.analyticsEvent.findMany({
        where: {
            rule: { shop },
            timestamp: { gte: thirtyDaysAgo }
        },
        include: {
            rule: {
                select: { id: true, name: true, hits: true }
            }
        },
        orderBy: { timestamp: "desc" }
    });

    // Aggregate by day for chart
    const dailyStats: Record<string, { blocked: number; totalCartValue: number }> = {};

    for (let i = 29; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const dateKey = date.toISOString().split('T')[0];
        dailyStats[dateKey] = { blocked: 0, totalCartValue: 0 };
    }

    events.forEach(event => {
        const dateKey = event.timestamp.toISOString().split('T')[0];
        if (dailyStats[dateKey]) {
            dailyStats[dateKey].blocked++;
            if (event.cartTotal) {
                dailyStats[dateKey].totalCartValue += event.cartTotal;
            }
        }
    });

    const chartData = Object.entries(dailyStats).map(([date, stats]) => ({
        date: new Date(date).toLocaleDateString("en-US", { month: "numeric", day: "numeric" }),
        blocked: stats.blocked,
        cartValue: Math.round(stats.totalCartValue)
    }));

    // Top triggered rules
    const ruleStats: Record<string, { name: string; count: number; totalCartValue: number }> = {};
    events.forEach(event => {
        if (!ruleStats[event.ruleId]) {
            ruleStats[event.ruleId] = {
                name: event.rule.name,
                count: 0,
                totalCartValue: 0
            };
        }
        ruleStats[event.ruleId].count++;
        if (event.cartTotal) {
            ruleStats[event.ruleId].totalCartValue += event.cartTotal;
        }
    });

    const topRules = Object.entries(ruleStats)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 10)
        .map(([id, stats]) => ({
            id,
            name: stats.name,
            count: stats.count,
            totalCartValue: stats.totalCartValue.toFixed(2)
        }));

    // Summary stats
    const totalBlocked = events.length;
    const totalCartValueBlocked = events.reduce((sum, e) => sum + (e.cartTotal || 0), 0);
    const uniqueRulesTriggered = Object.keys(ruleStats).length;

    return {
        chartData,
        topRules,
        summary: {
            totalBlocked,
            totalCartValueBlocked: totalCartValueBlocked.toFixed(2),
            uniqueRulesTriggered,
            period: "Last 30 days"
        }
    };
};

export default function Analytics() {
    const { chartData, topRules, summary } = useLoaderData<typeof loader>();
    const [loading, setLoading] = useState(false);

    return (
        <Page title="Analytics" fullWidth>
            <BlockStack gap="500">
                {/* Summary Cards */}
                <InlineGrid columns={{ xs: 1, sm: 2, md: 4 }} gap="400">
                    <Card>
                        <BlockStack gap="200">
                            <Text as="p" variant="bodySm" tone="subdued">Total Blocked</Text>
                            <Text as="p" variant="headingLg" fontWeight="bold">{summary.totalBlocked}</Text>
                            <Badge tone="critical">Purchases</Badge>
                        </BlockStack>
                    </Card>
                    <Card>
                        <BlockStack gap="200">
                            <Text as="p" variant="bodySm" tone="subdued">Cart Value Blocked</Text>
                            <Text as="p" variant="headingLg" fontWeight="bold">${summary.totalCartValueBlocked}</Text>
                            <Badge tone="warning">Prevented Revenue</Badge>
                        </BlockStack>
                    </Card>
                    <Card>
                        <BlockStack gap="200">
                            <Text as="p" variant="bodySm" tone="subdued">Rules Triggered</Text>
                            <Text as="p" variant="headingLg" fontWeight="bold">{summary.uniqueRulesTriggered}</Text>
                            <Badge tone="info">Unique Rules</Badge>
                        </BlockStack>
                    </Card>
                    <Card>
                        <BlockStack gap="200">
                            <Text as="p" variant="bodySm" tone="subdued">Period</Text>
                            <Text as="p" variant="headingLg" fontWeight="bold">30</Text>
                            <Badge>Days</Badge>
                        </BlockStack>
                    </Card>
                </InlineGrid>

                {/* Chart */}
                <Layout>
                    <Layout.Section>
                        <Card>
                            <BlockStack gap="400">
                                <div>
                                    <Text as="h2" variant="headingMd">
                                        Blocked Purchases Trend
                                    </Text>
                                    <Text as="p" tone="subdued">
                                        Daily blocked checkout attempts over the last 30 days
                                    </Text>
                                </div>

                                {loading ? (
                                    <SkeletonBodyText lines={10} />
                                ) : (
                                    <div style={{ height: "400px", width: "100%" }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <LineChart
                                                data={chartData}
                                                margin={{
                                                    top: 5,
                                                    right: 30,
                                                    left: 20,
                                                    bottom: 5,
                                                }}
                                            >
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                                <XAxis
                                                    dataKey="date"
                                                    fontSize={12}
                                                    tickLine={false}
                                                    axisLine={false}
                                                />
                                                <YAxis
                                                    fontSize={12}
                                                    tickLine={false}
                                                    axisLine={false}
                                                />
                                                <Tooltip />
                                                <Line
                                                    type="monotone"
                                                    dataKey="blocked"
                                                    name="Blocked"
                                                    stroke="#d82c0d"
                                                    strokeWidth={2}
                                                    activeDot={{ r: 6 }}
                                                    dot={false}
                                                />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                )}
                            </BlockStack>
                        </Card>
                    </Layout.Section>
                </Layout>

                {/* Top Triggered Rules */}
                <Layout>
                    <Layout.Section>
                        <Card>
                            <BlockStack gap="400">
                                <div>
                                    <Text as="h2" variant="headingMd">
                                        Top Triggered Rules
                                    </Text>
                                    <Text as="p" tone="subdued">
                                        Rules that blocked the most checkout attempts
                                    </Text>
                                </div>

                                {topRules.length === 0 ? (
                                    <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                                        <Text as="p" alignment="center" tone="subdued">
                                            No rule violations recorded yet. Rules will appear here once they start blocking checkouts.
                                        </Text>
                                    </Box>
                                ) : (
                                    <DataTable
                                        columnContentTypes={["text", "numeric", "numeric"]}
                                        headings={["Rule Name", "Times Triggered", "Cart Value Blocked"]}
                                        rows={topRules.map(rule => [
                                            rule.name,
                                            rule.count.toString(),
                                            `$${rule.totalCartValue}`
                                        ])}
                                    />
                                )}
                            </BlockStack>
                        </Card>
                    </Layout.Section>
                </Layout>
            </BlockStack>
        </Page>
    );
}
