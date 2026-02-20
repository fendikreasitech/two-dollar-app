import {
  Page,
  Layout,
  Text,
  Card,
  BlockStack,
  Button,
  Tabs,
  Badge,
  IndexTable,
  useIndexResourceState,
  IndexTableProps,
  InlineStack,
  Popover,
  ActionList,
  Icon,
  Grid,
  Box,
  Divider,
  List,
  Modal,
  DescriptionList,
} from "@shopify/polaris";
import { useAppBridge } from "@shopify/app-bridge-react";
import { MenuHorizontalIcon } from "@shopify/polaris-icons";
import { useState, useCallback, useMemo } from "react";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: any) => {
  const { admin } = await authenticate.admin(request);

  const response = await admin.graphql(
    `#graphql
        query {
            app {
                installation {
                    activeSubscriptions {
                        name
                        status
                        lineItems {
                          plan {
                            pricingDetails {
                              ... on AppRecurringPricing {
                                price { amount currencyCode }
                                interval
                              }
                            }
                          }
                        }
                    }
                }
            }
        }`
  );

  const data = await response.json();
  const activeSubs = data.data?.app?.installation?.activeSubscriptions || [];

  let activePlanName = 'Trial'; // Default
  if (activeSubs.length > 0 && activeSubs[0].status === 'ACTIVE') {
    activePlanName = activeSubs[0].name;
  }

  // DEV MODE OVERRIDE (Consistent with api.rules.tsx)
  if (process.env.NODE_ENV === 'development') {
    activePlanName = 'Complete Rules';
  }

  return { activePlanName, activeSubs };
};

export default function Billing() {
  const { activePlanName } = useLoaderData<typeof loader>();
  const shopify = useAppBridge();
  const [selected, setSelected] = useState(0);
  const [sortColumnIndex, setSortColumnIndex] = useState(0);
  const [sortDirection, setSortDirection] = useState<IndexTableProps["sortDirection"]>("ascending");
  const [modalActive, setModalActive] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);

  const handleTabChange = useCallback(
    (selectedTabIndex: number) => setSelected(selectedTabIndex),
    [],
  );

  const toggleModal = useCallback(() => setModalActive((active) => !active), []);

  const handleViewDetails = useCallback((plan: any) => {
    setSelectedPlan(plan);
    setModalActive(true);
  }, []);

  const tabs = [
    {
      id: "subscription-plan-1",
      content: "Subscription Plan",
      accessibilityLabel: "Subscription Plan",
      panelID: "subscription-plan-content-1",
    },
    {
      id: "invoice-history-1",
      content: "Invoice History",
      panelID: "invoice-history-content-1",
    },
  ];

  // Subscription Plans Data
  const subscriptionPlans = [
    {
      id: "trial",
      name: "Trial",
      fee: 0,
      currency: "USD",
      period: "1 month",
      rules: ["ALL (cannot be activated)"],
      permutations: [],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "cart-rules",
      name: "Cart Rules",
      fee: 2,
      currency: "USD",
      period: "per month",
      rules: ["Cart Rules"],
      permutations: [{ name: "Cart Rules", count: 64 }],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "product-rules",
      name: "Product Rules",
      fee: 2,
      currency: "USD",
      period: "per month",
      rules: ["Product Rules"],
      permutations: [{ name: "Product Rules", count: 48 }],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "variant-rules",
      name: "Variant Rules",
      fee: 2,
      currency: "USD",
      period: "per month",
      rules: ["Variant Rules"],
      permutations: [{ name: "Variant Rules", count: 48 }],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "collection-rules",
      name: "Collection Rules",
      fee: 2,
      currency: "USD",
      period: "per month",
      rules: ["Collection Rules"],
      permutations: [{ name: "Collection Rules", count: 48 }],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "combination-rules",
      name: "Combination Rules",
      fee: 2,
      currency: "USD",
      period: "per month",
      rules: ["Product <--> Product", "Variant <--> Variant", "Collection <--> Collection"],
      permutations: [
        { name: "Product <--> Product", count: 24 },
        { name: "Variant <--> Variant", count: 24 },
        { name: "Collection <--> Collection", count: 16 },
      ],
      analytics: true,
      simulator: true,
      isRecommended: false,
    },
    {
      id: "complete-rules",
      name: "Complete Rules",
      fee: 6,
      currency: "USD",
      period: "per month",
      pricingNote: "Pay for 3 subscriptions, get 5 rule types",
      rules: ["Cart Rules", "Product Rules", "Variant Rules", "Collection Rules", "Product <--> Product", "Variant <--> Variant", "Collection <--> Collection"],
      permutations: [
        { name: "Cart Rules", count: 64 },
        { name: "Product Rules", count: 48 },
        { name: "Variant Rules", count: 48 },
        { name: "Collection Rules", count: 48 },
        { name: "Product <--> Product", count: 24 },
        { name: "Variant <--> Variant", count: 24 },
        { name: "Collection <--> Collection", count: 16 },
      ],
      analytics: true,
      simulator: true,
      isRecommended: true,
    },
  ];

  // Mock data for Invoice History
  const invoices = [
    {
      id: "INV-2026-001",
      date: "2026-01-15",
      amount: "$6.00",
      status: "Paid",
      period: "Jan 2026",
      description: "Complete Rules - Monthly subscription",
      planName: "Complete Rules",
    },
    {
      id: "INV-2025-012",
      date: "2025-12-15",
      amount: "$6.00",
      status: "Paid",
      period: "Dec 2025",
      description: "Complete Rules - Monthly subscription",
      planName: "Complete Rules",
    },
    {
      id: "INV-2025-011",
      date: "2025-11-15",
      amount: "$6.00",
      status: "Paid",
      period: "Nov 2025",
      description: "Complete Rules - Monthly subscription",
      planName: "Complete Rules",
    },
    {
      id: "INV-2025-010",
      date: "2025-10-15",
      amount: "$2.00",
      status: "Paid",
      period: "Oct 2025",
      description: "Cart Rules - Monthly subscription",
      planName: "Cart Rules",
    },
    {
      id: "INV-2025-009",
      date: "2025-09-15",
      amount: "$2.00",
      status: "Paid",
      period: "Sep 2025",
      description: "Cart Rules - Monthly subscription",
      planName: "Cart Rules",
    },
    {
      id: "INV-2025-008",
      date: "2025-08-15",
      amount: "$2.00",
      status: "Paid",
      period: "Aug 2025",
      description: "Product Rules - Monthly subscription",
      planName: "Product Rules",
    },
    {
      id: "INV-2025-007",
      date: "2025-07-15",
      amount: "$0.00",
      status: "Paid",
      period: "Jul 2025",
      description: "Trial - Free trial period",
      planName: "Trial",
    },
  ];

  const sortedPlans = useMemo(() => {
    let sorted = [...subscriptionPlans];
    sorted.sort((a, b) => {
      let valueA: any;
      let valueB: any;

      switch (sortColumnIndex) {
        case 0: valueA = a.name; valueB = b.name; break;
        case 1: valueA = a.fee; valueB = b.fee; break;
        case 2: valueA = a.period; valueB = b.period; break;
        default: return 0;
      }

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return sortDirection === 'ascending'
          ? valueA.localeCompare(valueB)
          : valueB.localeCompare(valueA);
      }
      return 0;
    });
    return sorted;
  }, [sortColumnIndex, sortDirection]);

  const sortedInvoices = useMemo(() => {
    let sorted = [...invoices];
    sorted.sort((a, b) => {
      let valueA: any;
      let valueB: any;

      switch (sortColumnIndex) {
        case 0: valueA = a.id; valueB = b.id; break;
        case 1: valueA = a.date; valueB = b.date; break;
        case 2: valueA = a.amount; valueB = b.amount; break;
        case 3: valueA = a.status; valueB = b.status; break;
        default: return 0;
      }

      if (typeof valueA === 'string' && typeof valueB === 'string') {
        return sortDirection === 'ascending'
          ? valueA.localeCompare(valueB)
          : valueB.localeCompare(valueA);
      }
      return 0;
    });
    return sorted;
  }, [sortColumnIndex, sortDirection]);

  const planResourceName = { singular: "plan", plural: "plans" };
  const {
    selectedResources: selectedPlans,
    allResourcesSelected: allPlansSelected,
    handleSelectionChange: handlePlanSelectionChange,
  } = useIndexResourceState(sortedPlans);

  const invoiceResourceName = { singular: "invoice", plural: "invoices" };
  const {
    selectedResources: selectedInvoices,
    allResourcesSelected: allInvoicesSelected,
    handleSelectionChange: handleInvoiceSelectionChange,
  } = useIndexResourceState(sortedInvoices);

  const handleSort = (index: number, direction: IndexTableProps["sortDirection"]) => {
    setSortColumnIndex(index);
    setSortDirection(direction);
  };

  const planHeadings = [
    { title: "Plan Name" },
    { title: "Status" },
    { title: "Start Date" },
    { title: "Renewal Date" },
    { title: "Amount" },
    { title: "Billing Cycle" },
    { title: "Action" },
  ];

  const invoiceHeadings = [
    { title: "Invoice ID" },
    { title: "Date" },
    { title: "Plan" },
    { title: "Amount" },
    { title: "Status" },
    { title: "Action" },
  ];

  const tabContent = () => {
    switch (selected) {
      case 0: // Subscription Plan
        return (
          <Grid>
            {subscriptionPlans.map((plan) => (
              <Grid.Cell key={plan.id} columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                <Card>
                  <BlockStack gap="400">
                    {/* Header - Fixed Height */}
                    <Box minHeight="120px">
                      <BlockStack gap="200">
                        <InlineStack align="space-between" blockAlign="center">
                          <Text variant="headingMd" as="h2">
                            {plan.name}
                          </Text>
                          {plan.isRecommended && (
                            <Badge tone="success">Recommended</Badge>
                          )}
                          {activePlanName === plan.name && (
                            <Badge tone="info">Current Plan</Badge>
                          )}
                        </InlineStack>

                        {/* Price */}
                        <InlineStack align="start" blockAlign="baseline" gap="100">
                          <Text variant="heading2xl" as="p">
                            ${plan.fee}
                          </Text>
                          <Text variant="bodyMd" as="span" tone="subdued">
                            {plan.currency} / {plan.period}
                          </Text>
                        </InlineStack>

                        {plan.pricingNote && (
                          <Text variant="bodySm" as="p" tone="success">
                            {plan.pricingNote}
                          </Text>
                        )}
                      </BlockStack>
                    </Box>

                    <Divider />

                    {/* Features - Fixed Height Content Area */}
                    <Box minHeight="280px">
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">
                          Features
                        </Text>

                        {/* Rules Summary */}
                        <BlockStack gap="200">
                          <InlineStack align="space-between" blockAlign="center">
                            <Text variant="bodyMd" as="p" fontWeight="semibold">
                              Rules Included:
                            </Text>
                            <Badge tone="info">{plan.rules.length.toString()}</Badge>
                          </InlineStack>
                          {plan.rules.slice(0, 3).map((rule, idx) => (
                            <Text key={idx} variant="bodySm" as="p" tone="subdued">
                              • {rule}
                            </Text>
                          ))}
                          {plan.rules.length > 3 && (
                            <Text variant="bodySm" as="p" tone="subdued">
                              • And {plan.rules.length - 3} more...
                            </Text>
                          )}
                        </BlockStack>

                        {/* Permutations Summary */}
                        {plan.permutations.length > 0 && (
                          <BlockStack gap="200">
                            <Text variant="bodyMd" as="p" fontWeight="semibold">
                              Total Permutations:
                            </Text>
                            <Text variant="bodyLg" as="p" fontWeight="bold">
                              {plan.permutations.reduce((sum, p) => sum + p.count, 0)}
                            </Text>
                          </BlockStack>
                        )}

                        {/* Additional Features */}
                        <BlockStack gap="100">
                          <InlineStack gap="200" wrap={false}>
                            <Badge tone="success">Analytics</Badge>
                            <Badge tone="success">Simulator</Badge>
                          </InlineStack>
                        </BlockStack>
                      </BlockStack>
                    </Box>

                    <Divider />

                    {/* Action Buttons */}
                    <InlineStack gap="200">
                      {activePlanName === plan.name ? (
                        <Button variant="primary" size="large" fullWidth disabled>
                          Current Plan
                        </Button>
                      ) : (
                        <Button variant="primary" size="large" fullWidth>
                          {plan.fee === 0 ? "Start Trial" : "Subscribe"}
                        </Button>
                      )}

                      <Button
                        size="large"
                        fullWidth
                        onClick={() => handleViewDetails(plan)}
                      >
                        Details
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Card>
              </Grid.Cell>
            ))}
          </Grid>
        );
      case 1: // Invoice History
        return (
          <Card padding="0">
            <IndexTable
              resourceName={invoiceResourceName}
              itemCount={sortedInvoices.length}
              selectedItemsCount={
                allInvoicesSelected ? "All" : selectedInvoices.length
              }
              onSelectionChange={handleInvoiceSelectionChange}
              sortColumnIndex={sortColumnIndex}
              sortDirection={sortDirection}
              onSort={handleSort}
              sortToggleLabels={invoiceHeadings.reduce((acc, heading, index) => {
                if (index < 5) {
                  acc[index] = {
                    ascending: `${heading.title} ascending`,
                    descending: `${heading.title} descending`,
                  };
                }
                return acc;
              }, {} as any)}
              sortable={[true, true, true, true, true, false]}
              headings={invoiceHeadings as any}
            >
              {sortedInvoices.map((invoice, index) => (
                <InvoiceRow
                  key={invoice.id}
                  invoice={invoice}
                  index={index}
                  selected={selectedInvoices.includes(invoice.id)}
                />
              ))}
            </IndexTable>
          </Card>
        );
      default:
        return null;
    }
  };

  return (
    <Page title="Billing & Plan" fullWidth>
      <Layout>
        <Layout.Section>
          <Tabs tabs={tabs} selected={selected} onSelect={handleTabChange}>
            <Box paddingBlockStart="400">{tabContent()}</Box>
          </Tabs>
        </Layout.Section>
      </Layout>

      {/* Plan Details Modal */}
      <Modal
        open={modalActive}
        onClose={toggleModal}
        title={selectedPlan?.name || "Plan Details"}
        primaryAction={{
          content: selectedPlan?.fee === 0 ? "Start Trial" : "Subscribe Now",
          onAction: () => {
            console.log(`Subscribe to ${selectedPlan?.name}`);
            toggleModal();
          },
        }}
        secondaryActions={[
          {
            content: "Close",
            onAction: toggleModal,
          },
        ]}
      >
        <Modal.Section>
          {selectedPlan && (
            <BlockStack gap="400">
              {/* Pricing Information */}
              <Card>
                <BlockStack gap="300">
                  <Text variant="headingSm" as="h3">
                    Pricing
                  </Text>
                  <InlineStack align="start" blockAlign="baseline" gap="200">
                    <Text variant="heading2xl" as="p">
                      ${selectedPlan.fee}
                    </Text>
                    <Text variant="bodyLg" as="span" tone="subdued">
                      {selectedPlan.currency} / {selectedPlan.period}
                    </Text>
                  </InlineStack>
                  {selectedPlan.pricingNote && (
                    <Badge tone="success">{selectedPlan.pricingNote}</Badge>
                  )}
                </BlockStack>
              </Card>

              {/* All Rules */}
              <Card>
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingSm" as="h3">
                      All Rules
                    </Text>
                    <Badge tone="info">{`${selectedPlan.rules.length} rules`}</Badge>
                  </InlineStack>
                  <List>
                    {selectedPlan.rules.map((rule: string, idx: number) => (
                      <List.Item key={idx}>{rule}</List.Item>
                    ))}
                  </List>
                </BlockStack>
              </Card>

              {/* Permutations Details */}
              {selectedPlan.permutations.length > 0 && (
                <Card>
                  <BlockStack gap="300">
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="headingSm" as="h3">
                        Permutations Breakdown
                      </Text>
                      <Badge tone="attention">
                        {`Total: ${selectedPlan.permutations.reduce((sum: number, p: any) => sum + p.count, 0)}`}
                      </Badge>
                    </InlineStack>
                    <BlockStack gap="200">
                      {selectedPlan.permutations.map((perm: any, idx: number) => (
                        <InlineStack key={idx} align="space-between" blockAlign="center">
                          <Text variant="bodyMd" as="p">
                            {perm.name}
                          </Text>
                          <Badge>{`${perm.count} permutations`}</Badge>
                        </InlineStack>
                      ))}
                    </BlockStack>
                  </BlockStack>
                </Card>
              )}

              {/* Features */}
              <Card>
                <BlockStack gap="300">
                  <Text variant="headingSm" as="h3">
                    Additional Features
                  </Text>
                  <BlockStack gap="200">
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="bodyMd" as="p">
                        Analytics Dashboard
                      </Text>
                      <Badge tone={selectedPlan.analytics ? "success" : "critical"}>
                        {selectedPlan.analytics ? "Included" : "Not Included"}
                      </Badge>
                    </InlineStack>
                    <InlineStack align="space-between" blockAlign="center">
                      <Text variant="bodyMd" as="p">
                        Simulator Tool
                      </Text>
                      <Badge tone={selectedPlan.simulator ? "success" : "critical"}>
                        {selectedPlan.simulator ? "Included" : "Not Included"}
                      </Badge>
                    </InlineStack>
                  </BlockStack>
                </BlockStack>
              </Card>

              {/* Recommendation */}
              {selectedPlan.isRecommended && (
                <Card>
                  <BlockStack gap="200">
                    <Badge tone="success" size="large">
                      ⭐ Recommended Plan
                    </Badge>
                    <Text variant="bodyMd" as="p" tone="subdued">
                      This is our most popular plan, offering the best value for money.
                    </Text>
                  </BlockStack>
                </Card>
              )}
            </BlockStack>
          )}
        </Modal.Section>
      </Modal>
    </Page>
  );
}


function SubscriptionPlanRow({
  plan,
  index,
  selected,
}: {
  plan: any;
  index: number;
  selected: boolean;
}) {
  const [active, setActive] = useState(false);
  const toggleActive = useCallback(() => setActive((active) => !active), []);

  const handleAction = (action: string) => {
    console.log(`Action: ${action} on plan ${plan.name}`);
    setActive(false);
  };

  const actionActivator = (
    <Button
      onClick={toggleActive}
      variant="plain"
      icon={<Icon source={MenuHorizontalIcon} tone="base" />}
    />
  );

  return (
    <IndexTable.Row id={plan.id} key={plan.id} selected={selected} position={index}>
      <IndexTable.Cell>
        <Text variant="bodyMd" fontWeight="bold" as="span">
          {plan.name}
        </Text>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Badge tone={plan.status === "Active" ? "success" : undefined}>
          {plan.status}
        </Badge>
      </IndexTable.Cell>
      <IndexTable.Cell>{plan.startDate}</IndexTable.Cell>
      <IndexTable.Cell>{plan.renewalDate}</IndexTable.Cell>
      <IndexTable.Cell>{plan.amount}</IndexTable.Cell>
      <IndexTable.Cell>{plan.billingCycle}</IndexTable.Cell>
      <IndexTable.Cell>
        <Popover
          active={active}
          activator={actionActivator}
          onClose={toggleActive}
        >
          <ActionList
            items={[
              { content: "View Details", onAction: () => handleAction("View Details") },
              {
                content: "Change Plan",
                onAction: () => handleAction("Change Plan"),
              },
              {
                content: "Cancel Subscription",
                destructive: true,
                onAction: () => handleAction("Cancel"),
              },
            ]}
          />
        </Popover>
      </IndexTable.Cell>
    </IndexTable.Row>
  );
}

function InvoiceRow({
  invoice,
  index,
  selected,
}: {
  invoice: any;
  index: number;
  selected: boolean;
}) {
  const [active, setActive] = useState(false);
  const toggleActive = useCallback(() => setActive((active) => !active), []);

  const handleAction = (action: string) => {
    console.log(`Action: ${action} on invoice ${invoice.id}`);
    setActive(false);
  };

  const actionActivator = (
    <Button
      onClick={toggleActive}
      variant="plain"
      icon={<Icon source={MenuHorizontalIcon} tone="base" />}
    />
  );

  return (
    <IndexTable.Row id={invoice.id} key={invoice.id} selected={selected} position={index}>
      <IndexTable.Cell>
        <Text variant="bodyMd" fontWeight="bold" as="span">
          {invoice.id}
        </Text>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Text variant="bodySm" as="span" tone="subdued">
          {invoice.date}
        </Text>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Badge tone="info">{invoice.planName}</Badge>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Text variant="bodyMd" fontWeight="semibold" as="span">
          {invoice.amount}
        </Text>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Badge tone={invoice.status === "Paid" ? "success" : "warning"}>
          {invoice.status}
        </Badge>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <Popover
          active={active}
          activator={actionActivator}
          onClose={toggleActive}
        >
          <ActionList
            items={[
              { content: "Download PDF", onAction: () => handleAction("Download") },
              { content: "View Details", onAction: () => handleAction("View Details") },
              { content: "Email Invoice", onAction: () => handleAction("Email") },
            ]}
          />
        </Popover>
      </IndexTable.Cell>
    </IndexTable.Row>
  );
}
