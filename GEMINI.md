# twodollar-checkout-rules

This project is a Shopify app built with React Router, designed to implement and manage checkout rules and customizations. It leverages Shopify Functions and UI extensions to enhance the checkout experience.

## Project Overview

- **Purpose:** Provide checkout validations, transformations, and customizations for Shopify stores.
- **Main Technologies:**
    - **Framework:** [React Router (v7)](https://reactrouter.com/)
    - **Database & ORM:** [Prisma](https://www.prisma.io/) with SQLite (default).
    - **Shopify Integration:** [@shopify/shopify-app-react-router](https://shopify.dev/docs/api/shopify-app-react-router)
    - **Styling:** [Shopify Polaris](https://polaris.shopify.com/) for Admin UI.
    - **Extensions:** Shopify Functions (Rust), Checkout UI (React), Web Pixels (TypeScript).

## Extensions

The project includes several Shopify extensions located in the `extensions/` directory:

- **cart-checkout-validation:** A Shopify Function (Rust) for cart and checkout validation.
- **cart-transformer:** A Shopify Function (Rust) for cart transformations.
- **checkout-ui:** A Checkout UI extension (React) for customizing the checkout page.
- **delivery-customization:** A Shopify Function (Rust) for customizing delivery options.
- **payment-customization:** A Shopify Function (Rust) for customizing payment methods.
- **web-pixel:** A Web Pixel extension (TypeScript) for tracking events.

## Building and Running

### Prerequisites

- [Shopify CLI](https://shopify.dev/docs/apps/tools/cli) installed.
- Node.js (>=20.19 <22 || >=22.12).
- Rust and `wasm32-unknown-unknown` target (for Functions).

### Key Commands

- `npm run dev`: Starts the Shopify app in development mode, including tunnel and extension previews.
- `npm run build`: Builds the React Router app for production.
- `npm run deploy`: Deploys the app and its extensions to Shopify.
- `npm run setup`: Initializes the database (Prisma generate and migrate).
- `npm run typecheck`: Runs type checking for the main app.
- `npm run lint`: Runs ESLint for code quality.

## Development Conventions

- **Shopify API Access:** Always use the `shopify` object and `authenticate` methods exported from `app/shopify.server.ts` for Admin API interactions.
- **UI Components:** Use [Polaris](https://polaris.shopify.com/) components for consistency within the Shopify Admin.
- **GraphQL:** Use the Shopify Admin GraphQL API for most data operations. Type definitions are generated and can be found in `app/types/`.
- **Functions:** Shopify Functions are located in `extensions/` and written in Rust. They compile to WASM for execution on Shopify's servers.
- **Checkout UI:** Use components from `@shopify/ui-extensions-react/checkout` for Checkout UI extensions.

## Gemini Added Memories
- **IMPORTANT: Always use shopify-dev-mcp tools (learn_shopify_api, validate_graphql_codeblocks, etc.) when working on the 'twodollar-checkout-rules' project.**
