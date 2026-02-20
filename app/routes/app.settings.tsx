import {
    Page,
    Layout,
    Card,
    Text,
    BlockStack,
    TextField,
    Tabs,
    Button,
    InlineStack,
    Badge,
    Banner,
} from "@shopify/polaris";
import { useState, useCallback, useEffect } from "react";
import { useLoaderData, useFetcher, useActionData } from "react-router";
import { authenticate } from "../shopify.server";

// LOADER: Fetch Settings from Metafield
export const loader = async ({ request }: any) => {
    const { admin } = await authenticate.admin(request);

    // Fetch Settings Metafield
    const response = await admin.graphql(
        `#graphql
        query {
            shop {
                id
                metafield(namespace: "dua_dollar", key: "settings") {
                    value
                }
            }
        }`
    );
    const data = await response.json();
    const settingsJson = data.data?.shop?.metafield?.value;
    const settings = settingsJson ? JSON.parse(settingsJson) : { appName: "", webhookUrl: "" };

    return { settings };
};

// ACTION: Save Settings to Metafield
export const action = async ({ request }: any) => {
    const { admin } = await authenticate.admin(request);
    const formData = await request.formData();
    const appName = formData.get("appName");
    const webhookUrl = formData.get("webhookUrl");

    const settings = { appName, webhookUrl };

    // Get Shop ID for OwnerId
    const shopResponse = await admin.graphql(`#graphql query { shop { id } }`);
    const shopData = await shopResponse.json();
    const shopId = shopData.data.shop.id;

    const response = await admin.graphql(
        `#graphql
        mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
                userErrors {
                    field
                    message
                }
            }
        }`,
        {
            variables: {
                metafields: [
                    {
                        namespace: "dua_dollar",
                        key: "settings",
                        type: "json",
                        value: JSON.stringify(settings),
                        ownerId: shopId
                    }
                ]
            }
        }
    );

    const result = await response.json();
    if (result.data?.metafieldsSet?.userErrors?.length > 0) {
        return { error: result.data.metafieldsSet.userErrors[0].message };
    }

    return { success: true, settings };
};

export default function Settings() {
    const { settings: initialSettings } = useLoaderData() as any;
    const actionData = useActionData() as any;
    const fetcher = useFetcher();

    const [selected, setSelected] = useState(0);
    const [appName, setAppName] = useState(initialSettings?.appName || "");
    const [webhookUrl, setWebhookUrl] = useState(initialSettings?.webhookUrl || "");
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    useEffect(() => {
        if (actionData?.success) {
            setToastMsg("Settings saved successfully.");
        } else if (actionData?.error) {
            setToastMsg(`Error: ${actionData.error}`);
        }
    }, [actionData]);

    const handleSave = () => {
        fetcher.submit({ appName, webhookUrl }, { method: "POST" });
    };

    const handleTabChange = useCallback(
        (selectedTabIndex: number) => setSelected(selectedTabIndex),
        [],
    );

    const tabs = [
        {
            id: "general-1",
            content: "General",
            accessibilityLabel: "General Settings",
            panelID: "general-content-1",
        },
        {
            id: "ai-settings-1",
            content: "AI Settings",
            panelID: "ai-settings-content-1",
        },
        {
            id: "api-keys-1",
            content: "API Keys",
            panelID: "api-keys-content-1",
        },
        {
            id: "integrations-1",
            content: "Integrations",
            panelID: "integrations-content-1",
        },
    ];

    // Mock data for API Keys (unchanged)
    const apiKeys = [
        {
            id: "1",
            name: "Production Key",
            key: "sk_live_51234567890abcdef",
            status: "Active",
            createdDate: "2024-01-15",
        },
        {
            id: "2",
            name: "Development Key",
            key: "sk_test_98765432100fedcba",
            status: "Active",
            createdDate: "2023-12-01",
        },
    ];

    // Mock data for Integrations (unchanged)
    const integrations = [
        {
            id: "1",
            name: "Slack",
            status: "Connected",
            description: "Send notifications to Slack",
        },
        {
            id: "2",
            name: "Webhooks",
            status: "Configured",
            description: "Custom webhook integrations",
        },
        {
            id: "3",
            name: "Email Notifications",
            status: "Not Connected",
            description: "Email alerts for important events",
        },
    ];

    const tabContent = () => {
        switch (selected) {
            case 0: // General
                return (
                    <Card>
                        <BlockStack gap="400">
                            {toastMsg && <Banner tone={actionData?.error ? "critical" : "success"}>{toastMsg}</Banner>}
                            <Text as="h2" variant="headingMd">
                                General Settings
                            </Text>
                            <TextField
                                label="App Name"
                                value={appName}
                                onChange={setAppName}
                                autoComplete="off"
                                helpText="Internal name for this app instance."
                            />
                            <TextField
                                label="Webhook URL"
                                value={webhookUrl}
                                onChange={setWebhookUrl}
                                placeholder="https://example.com/webhook"
                                autoComplete="off"
                                helpText="URL to send rule violation events to."
                            />
                            <InlineStack align="end">
                                <Button variant="primary" onClick={handleSave} loading={fetcher.state === 'submitting'}>Save Changes</Button>
                            </InlineStack>
                        </BlockStack>
                    </Card>
                );
            case 1: // AI Settings
                return (
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">
                                ✨ AI Configuration
                            </Text>
                            <Banner tone="info">
                                <p>
                                    AI-powered features help you create and optimize validation rules based on
                                    e-commerce best practices and your shop's data patterns.
                                </p>
                            </Banner>

                            <BlockStack gap="300">
                                <Text as="h3" variant="headingSm">Supported AI Providers</Text>

                                <Card>
                                    <BlockStack gap="200">
                                        <InlineStack align="space-between" blockAlign="center">
                                            <BlockStack gap="100">
                                                <Text as="span" fontWeight="semibold">Google Gemini</Text>
                                                <Text as="span" variant="bodySm" tone="subdued">
                                                    Fast and cost-effective. Recommended for most use cases.
                                                </Text>
                                            </BlockStack>
                                            <Badge tone="success">Recommended</Badge>
                                        </InlineStack>
                                        <Text as="p" variant="bodySm">
                                            Set <code>GEMINI_API_KEY</code> in your environment variables.
                                        </Text>
                                    </BlockStack>
                                </Card>

                                <Card>
                                    <BlockStack gap="200">
                                        <InlineStack align="space-between" blockAlign="center">
                                            <BlockStack gap="100">
                                                <Text as="span" fontWeight="semibold">OpenAI GPT</Text>
                                                <Text as="span" variant="bodySm" tone="subdued">
                                                    Most capable for complex rule suggestions.
                                                </Text>
                                            </BlockStack>
                                            <Badge>Alternative</Badge>
                                        </InlineStack>
                                        <Text as="p" variant="bodySm">
                                            Set <code>OPENAI_API_KEY</code> in your environment variables.
                                        </Text>
                                    </BlockStack>
                                </Card>
                            </BlockStack>

                            <BlockStack gap="300">
                                <Text as="h3" variant="headingSm">AI Features</Text>
                                <BlockStack gap="200">
                                    <InlineStack gap="200" blockAlign="start">
                                        <div style={{ width: '24px', textAlign: 'center' }}>✨</div>
                                        <BlockStack gap="100">
                                            <Text as="span" fontWeight="semibold">AI Rule Suggestions</Text>
                                            <Text as="span" variant="bodySm" tone="subdued">
                                                Get AI-generated rule recommendations based on your existing rules and e-commerce best practices.
                                                Access this from the Rules list page.
                                            </Text>
                                        </BlockStack>
                                    </InlineStack>
                                    <InlineStack gap="200" blockAlign="start">
                                        <div style={{ width: '24px', textAlign: 'center' }}>🔧</div>
                                        <BlockStack gap="100">
                                            <Text as="span" fontWeight="semibold">Rule Improvements</Text>
                                            <Text as="span" variant="bodySm" tone="subdued">
                                                Analyze existing rules and get suggestions to optimize their configuration.
                                                Access this from the Rule edit page.
                                            </Text>
                                        </BlockStack>
                                    </InlineStack>
                                </BlockStack>
                            </BlockStack>

                            <Banner>
                                <p>
                                    <strong>Note:</strong> AI features require API keys to be configured in the server environment.
                                    Contact your administrator if AI features are not available.
                                </p>
                            </Banner>
                        </BlockStack>
                    </Card>
                );
            case 2: // API Keys
                return (
                    <Card>
                        <BlockStack gap="400">
                            <InlineStack align="space-between" blockAlign="center">
                                <Text as="h2" variant="headingMd">
                                    API Keys
                                </Text>
                                <Button variant="primary">Generate New Key</Button>
                            </InlineStack>
                            <BlockStack gap="300">
                                {apiKeys.map((apiKey) => (
                                    <Card key={apiKey.id}>
                                        <BlockStack gap="300">
                                            <InlineStack align="space-between" blockAlign="center">
                                                <div style={{ flex: 1 }}>
                                                    <Text as="h3" variant="headingMd">
                                                        {apiKey.name}
                                                    </Text>
                                                    <Text as="p" variant="bodyMd" tone="subdued">
                                                        Created: {apiKey.createdDate}
                                                    </Text>
                                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "8px" }}>
                                                        <code style={{ padding: "4px 8px", backgroundColor: "#f5f5f5", borderRadius: "4px", fontSize: "12px", wordBreak: "break-all" }}>
                                                            {apiKey.key}
                                                        </code>
                                                        <Button
                                                            variant="tertiary"
                                                            size="slim"
                                                            onClick={() => {
                                                                navigator.clipboard.writeText(apiKey.key);
                                                                console.log("Copied");
                                                            }}
                                                        >
                                                            Copy
                                                        </Button>
                                                    </div>
                                                </div>
                                                <Badge tone="success">{apiKey.status}</Badge>
                                            </InlineStack>
                                            <InlineStack gap="200">
                                                <Button variant="tertiary" size="slim">
                                                    Rotate Key
                                                </Button>
                                                <Button variant="tertiary" tone="critical" size="slim">
                                                    Revoke
                                                </Button>
                                            </InlineStack>
                                        </BlockStack>
                                    </Card>
                                ))}
                            </BlockStack>
                        </BlockStack>
                    </Card>
                );
            case 3: // Integrations
                return (
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">
                                Integrations
                            </Text>
                            <BlockStack gap="300">
                                {integrations.map((integration) => (
                                    <Card key={integration.id}>
                                        <InlineStack align="space-between" blockAlign="center">
                                            <div>
                                                <Text as="h3" variant="headingMd">
                                                    {integration.name}
                                                </Text>
                                                <Text as="p" variant="bodyMd" tone="subdued">
                                                    {integration.description}
                                                </Text>
                                            </div>
                                            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                                <Badge
                                                    tone={
                                                        integration.status === "Connected" || integration.status === "Configured"
                                                            ? "success"
                                                            : "info"
                                                    }
                                                >
                                                    {integration.status}
                                                </Badge>
                                                <Button
                                                    variant="primary"
                                                    size="slim"
                                                    onClick={() => console.log(`${integration.name} clicked`)}
                                                >
                                                    {integration.status === "Not Connected" ? "Connect" : "Manage"}
                                                </Button>
                                            </div>
                                        </InlineStack>
                                    </Card>
                                ))}
                            </BlockStack>
                        </BlockStack>
                    </Card>
                );
            default:
                return null;
        }
    };

    return (
        <Page title="Settings" fullWidth>
            <Layout>
                <Layout.Section>
                    <Tabs tabs={tabs} selected={selected} onSelect={handleTabChange}>
                        <div style={{ marginTop: "1rem" }}>{tabContent()}</div>
                    </Tabs>
                </Layout.Section>
            </Layout>
        </Page>
    );
}
