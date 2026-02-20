import {
    Page,
    Layout,
    Text,
    Card,
    BlockStack,
    IndexTable,
    useIndexResourceState,
} from "@shopify/polaris";

export default function InvoiceHistory() {
    const orders = [
        {
            id: "1020",
            price: "$10.00",
            date: "Jan 12, 2026",
            status: "Paid",
        },
        {
            id: "1019",
            price: "$10.00",
            date: "Dec 12, 2025",
            status: "Paid",
        },
    ];
    const resourceName = {
        singular: "invoice",
        plural: "invoices",
    };

    const { selectedResources, allResourcesSelected, handleSelectionChange } =
        useIndexResourceState(orders);

    const rowMarkup = orders.map(
        ({ id, price, date, status }, index) => (
            <IndexTable.Row
                id={id}
                key={id}
                selected={selectedResources.includes(id)}
                position={index}
            >
                <IndexTable.Cell>
                    <Text variant="bodyMd" fontWeight="bold" as="span">
                        {id}
                    </Text>
                </IndexTable.Cell>
                <IndexTable.Cell>{date}</IndexTable.Cell>
                <IndexTable.Cell>{status}</IndexTable.Cell>
                <IndexTable.Cell>{price}</IndexTable.Cell>
            </IndexTable.Row>
        ),
    );

    return (
        <Page title="Invoice History">
            <Layout>
                <Layout.Section>
                    <Card>
                        <BlockStack gap="400">
                            <Text as="h2" variant="headingMd">
                                Billing History
                            </Text>
                            <IndexTable
                                resourceName={resourceName}
                                itemCount={orders.length}
                                selectedItemsCount={
                                    allResourcesSelected ? "All" : selectedResources.length
                                }
                                onSelectionChange={handleSelectionChange}
                                headings={[
                                    { title: "Invoice ID" },
                                    { title: "Date" },
                                    { title: "Status" },
                                    { title: "Amount" },
                                ]}
                            >
                                {rowMarkup}
                            </IndexTable>
                        </BlockStack>
                    </Card>
                </Layout.Section>
            </Layout>
        </Page>
    );
}
