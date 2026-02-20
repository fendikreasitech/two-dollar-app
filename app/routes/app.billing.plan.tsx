import {
    Page,
    Layout,
    Text,
    Card,
    BlockStack,
    Button,
} from "@shopify/polaris";
import { useAppBridge } from "@shopify/app-bridge-react";

export default function SubscriptionPlan() {
    const shopify = useAppBridge();

    return (
        <Page title="Subscription Plan">
            <Layout>
                <Layout.Section>
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">
                                Current Plan
                            </Text>
                            <Text as="p" variant="bodyMd">
                                You are currently on the <strong>Free Tier</strong>.
                            </Text>
                            <Button onClick={() => shopify.toast.show("Upgrade clicked")}>Upgrade Plan</Button>
                        </BlockStack>
                    </Card>
                </Layout.Section>
            </Layout>
        </Page>
    );
}
