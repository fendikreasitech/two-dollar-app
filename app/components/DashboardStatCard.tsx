import { Card, BlockStack, Text, Icon } from "@shopify/polaris";
import React from "react";

interface DashboardStatCardProps {
    title: string;
    value: string;
    description: string;
    icon: React.FunctionComponent<React.SVGProps<SVGSVGElement>>;
    descriptionTone?: "subdued" | "critical" | "success";
    trend?: string;
}

export function DashboardStatCard({
    title,
    value,
    description,
    icon,
    descriptionTone = "subdued",
    trend,
}: DashboardStatCardProps) {
    return (
        <Card>
            <BlockStack gap="200">
                <div style={{ position: "relative" }}>
                    <Text as="h3" variant="headingSm" fontWeight="medium">
                        {title}
                    </Text>
                    <div style={{ position: "absolute", top: 0, right: 0 }}>
                        <Icon source={icon} tone="subdued" />
                    </div>
                </div>
                <BlockStack gap="050">
                    <Text as="p" variant="headingLg">
                        {value}
                    </Text>
                    {trend && (
                        <Text as="span" variant="bodySm" tone="success" fontWeight="bold">
                            {trend}
                        </Text>
                    )}
                </BlockStack>
                <Text as="p" variant="bodySm" tone={descriptionTone}>
                    {description}
                </Text>
            </BlockStack>
        </Card>
    );
}
