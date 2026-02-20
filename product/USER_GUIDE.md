# Dua Dollar Validation - Merchant User Guide

Welcome to the **Dua Dollar Validation App**! This guide will help you set up powerful validation rules to protect your store's profits and ensure smooth operations.

## 1. Getting Started

### Dashboard Overview
The Dashboard is your command center.
*   **Active Rules**: Rules that are currently live and checking customer carts.
*   **Trial Rules**: Rules running in "Simulation Mode". They calculate hits but do **not** block customers. Use this to safely test new ideas.
*   **Validation Trends**: A chart showing how many times your rules have triggered over the last 7 days.
*   **Leaderboard**: Shows your top 10 most frequent rules.

---

## 2. Creating Rules

Navigate to the **Rules** tab and click **Create Rule**. Follow these steps to configure your validation rule.

### Step 1: Basic Configuration
*   **Name**: Give your rule a clear name (e.g., "Limit 1 VIP Product").
*   **Description**: Optional notes to explain what this rule does.
*   **Status**:
    *   **Draft**: Saved but not yet active. Edit anytime without affecting customers.
    *   **Testing**: Runs silently — tracks hits but does **not** block customers. Use to test before going live.
    *   **Active**: Enforces the rule immediately on all customer carts.
    *   **Inactive**: Paused. Rule is saved but not running.
*   **Priority**:
    *   **High**: Checked first (runs before Medium and Low rules).
    *   **Medium**: Default priority.
    *   **Low**: Checked last.

### Step 2: Define Scope (Target)
Choose what the rule validates:

**Single-Item Scopes:**
*   **Cart**: Validates the entire cart (e.g., minimum total amount).
*   **Product**: Validates specific products.
*   **Variant**: Validates specific product variants.
*   **Collection**: Validates groups of products from a collection.

**Cross-Item Scopes (Advanced):**
*   **Product ↔ Product**: Compare two different groups of products against each other.
*   **Variant ↔ Variant**: Compare two different groups of variants against each other.
*   **Collection ↔ Collection**: Compare two groups of collections against each other.

> **Note**: Cross-Item rules require you to define two groups — **Group A** (source) and **Group B** (comparison). Group A and Group B must contain different items.

### Step 3: Choose Constraint & Measurement
Select both a **Constraint** (what kind of limit) and a **Measurement** (what to count/measure). Valid combinations depend on the selected scope.

**Available Constraints:**
*   **Minimum**: Value must be at or above the threshold.
*   **Maximum**: Value must be at or below the threshold.
*   **Exact**: Value must equal exactly the threshold.
*   **Range**: Value must fall between a minimum and maximum.
*   **Forbidden**: The item must NOT be present in the cart.
*   **Required**: The item MUST be present in the cart.
*   **Mutually Exclusive** *(Cross-Item only)*: Group A and Group B cannot both exist in the cart.
*   **Required Together** *(Cross-Item only)*: If Group A is in the cart, Group B MUST also be present.
*   **Max Combined** *(Product↔Product / Variant↔Variant only)*: Combined quantity of both groups cannot exceed the limit.

**Available Measurements:**
*   **Quantity**: Number of items (units).
*   **Monetary Amount**: Total price value in cart currency.
*   **Item Count**: Number of unique distinct items in cart.
*   **Presence**: Whether the item exists in the cart or not.

**Valid Scope → Constraint → Measurement combinations:**

| Scope | Constraint | Measurement |
|---|---|---|
| Cart | Minimum, Maximum | Quantity **or** Monetary Amount |
| Cart | Exact, Range | Monetary Amount |
| Cart | Required, Forbidden | Presence |
| Product / Variant / Collection | Minimum, Maximum, Exact, Range | Quantity |
| Product / Variant / Collection | Required, Forbidden | Presence |
| Product↔Product / Variant↔Variant | Mutually Exclusive, Required Together | Presence |
| Product↔Product / Variant↔Variant | Max Combined | Quantity |
| Collection↔Collection | Mutually Exclusive, Required Together | Presence |

> **Note**: Constraints that are not valid for the selected scope will be grayed out and unselectable.

### Step 4: Set Conditions (Optional)
Refine **WHO** or **WHEN** the rule applies. Multiple conditions use **AND logic** — all must be true for the rule to trigger.

Each condition has three parts: **Attribute**, **Operator**, and **Value**.

**Available Attributes:**
| Attribute | Description | Example Value |
|---|---|---|
| **Country** | Buyer's shipping country | `ID`, `US`, `SG` |
| **Region** | Buyer's region/state/province | `Jawa Barat`, `California` |
| **Customer Type** | Whether the buyer is a member or guest | `member`, `guest` |
| **Currency** | Cart currency code | `USD`, `IDR`, `SGD` |
| **Shipping Method** | Name of selected shipping method | `JNE`, `Standard Shipping` |
| **Time/Date** | Current date/time | `2026-06-01` |

**Available Operators:**
| Operator | Description |
|---|---|
| **Equals** | Exact match |
| **Not Equal** | Does not match |
| **Greater Than** | Value is greater than |
| **Less Than** | Value is less than |
| **In List** | Value is one of a comma-separated list |
| **Not In List** | Value is not in the list |

**Examples:**
*   `Country` **Equals** `ID` → Only applies to Indonesian shoppers.
*   `Currency` **Equals** `USD` → Only applies to USD transactions.
*   `Customer Type` **Not Equal** `member` → Applies only to guests.
*   `Shipping Method` **In List** `JNE, JNT, SiCepat` → Applies to these couriers.
*   `Time/Date` **Greater Than** `2026-01-01` → Applies after January 1, 2026.

### Step 5: Quick Test Before Saving
Before saving, use the **Quick Test** section at the bottom of the form.
1.  **Generate Scenarios**: Click "Pass Scenario" or "Fail Scenario" to auto-generate a cart that should pass or fail your rule.
2.  **Run Test**: Click "Run Quick Test" to instantly validate your logic without leaving the page.
3.  **Review Result**: You'll see a banner indicating if the mock cart was Allowed or Blocked.

> **Note on Plan Restrictions**:
> Some scopes (like Collection or Cross-Item) may be restricted based on your subscription plan.
> *   **Included**: You can use this scope freely.
> *   **Draft Only**: You can create the rule, but you simply cannot set it to **Active**. Upgrade your plan to unlock these features.

### Step 6: Save & Activate Your Rule
1.  **Save Draft**: Click "Save" to keep your rule as a draft. You can edit it anytime.
2.  **Activate**: Toggle the **Status** to "Active" to enforce the rule immediately across all customer carts.
3.  **Verification**: Check the **Rules** tab to confirm your rule appears in the list with the correct status.

---

## 3. Advanced Strategy Examples

### Scenario A: "Beli Laptop Wajib Beli Tas" (Bundling)
*   **Scope**: `Product vs Product`
*   **Group 1**: Select "Macbook Pro"
*   **Group 2**: Select "Laptop Bag"
*   **Constraint**: `Required Together`
*   **Result**: If customer adds Macbook but no Bag, they cannot checkout.

### Scenario B: "Produk Khusus Member VIP"
*   **Scope**: `Product`
*   **Target**: Select "Gold Watch"
*   **Constraint**: `Forbidden` (Yes, forbidden!)
*   **Condition**: `Customer Type` **Not Equal** `Member`
*   **Result**: If a non-member tries to buy it, the Forbidden rule triggers. Members pass safely.

### Scenario C: "Maksimal 2 Barang Diskon per Orang"
*   **Scope**: `Collection`
*   **Target**: Select "Flash Sale Collection"
*   **Measurement**: `Quantity`
*   **Constraint**: `Max 2`
*   **Result**: Customer can buy max 2 items total from that collection.

---

## 4. Simulator

Before going live, use the **Simulator** tab.
1.  **Mock User**: Enter a Country and Currency to simulate different shoppers.
2.  **Add Items**: Add products to your fake cart.
3.  **Cross-Item Testing**: Use the **Group ID** field (1 or 2) to simulate matching different Rule Groups.
4.  **Run Validation**: See exactly which rules pass or fail.

## 5. Analytics

Check the **Analytics** tab for detailed reports.
*   See which rules are blocking the most revenue.
*   Identify trends in invalid attempts (fraud prevention).
