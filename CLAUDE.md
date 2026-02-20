# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Important: Always Use Shopify Dev MCP

This project is configured with the **Shopify Dev MCP** server. When working with:
- **Shopify GraphQL APIs** - Use `introspect_graphql_schema` and `validate_graphql_codeblocks` tools
- **Polaris components** - Use `validate_component_codeblocks` tool
- **Documentation questions** - Use `search_docs_chunks` and `fetch_full_docs` tools
- **Extension development** - Use `learn_extension_target_types` tool

**Before writing any Shopify-related code**, call `learn_shopify_api` with the appropriate API context (admin, polaris-app-home, polaris-checkout-extensions, functions, etc.) to get a conversationId, then pass that conversationId to all subsequent Shopify MCP tool calls.

This ensures accurate, up-to-date Shopify APIs and prevents hallucinated fields or components.

## Project Overview

This is a Shopify app that extends checkout functionality using multiple extension types. The app uses React Router 7 with TypeScript, Prisma for session storage, and includes multiple Rust-based Shopify Functions.

## Development Commands

```bash
# Start local development (handles tunnel, auth, env vars, builds)
npm run dev

# Build the production bundle
npm run build

# Start production server
npm run start

# Run inside Docker
npm run docker-start

# Lint code
npm run lint

# Type checking
npm run typecheck

# Database setup (generate Prisma client and run migrations)
npm run setup

# Shopify CLI commands
npm run deploy           # Deploy app to production
npm run generate         # Generate new extensions/resources
npm run config:link      # Link to existing app config
npm run config:use       # Switch app configurations
npm run env              # Manage environment variables
```

## Architecture

### Tech Stack
- **Frontend**: React Router 7 (SSR) with TypeScript
- **Backend**: Node.js server via React Router
- **Database**: Prisma ORM with SQLite (default)
- **UI**: Shopify Polaris components
- **Extensions**: Rust-based Shopify Functions (compiled to WASM)

### Directory Structure

```
app/                      # Main app (React Router)
├── routes/               # File-based routing
│   ├── app.*.tsx        # Main app routes (embedded in Shopify admin)
│   ├── auth.*.tsx       # Authentication flows
│   └── webhooks.*.tsx   # Webhook handlers
├── shopify.server.ts    # Shopify app configuration & authentication
└── db.server.ts         # Prisma database connection

extensions/               # Shopify extensions (workspace packages)
├── checkout-ui/         # React-based UI extension (JSX)
├── cart-checkout-validation/    # Rust function (WASM)
├── cart-transformer/            # Rust function (WASM)
├── delivery-customization/      # Rust function (WASM)
├── payment-customization/       # Rust function (WASM)
└── web-pixel/                   # Analytics pixel

prisma/
└── schema.prisma          # Database schema (Session model for OAuth storage)
```

### Authentication Pattern

Shopify authentication is configured in `app/shopify.server.ts` using `@shopify/shopify-app-react-router`. All authenticated routes use:

```typescript
const { admin, session } = await shopify.authenticate.admin(request);
```

For webhooks:
```typescript
const { admin, session } = await shopify.authenticate.webhook(request);
```

**Important**: Always use the `redirect` function returned from `authenticate.admin()`, not the one from `react-router`, to maintain embedded app session state.

### Webhooks

Webhooks are defined in two places:
1. **`shopify.app.toml`** - App-level subscriptions (automatically synced on deploy)
2. **Route handlers** in `app/routes/webhooks.*.tsx` - Implementation

Current webhooks:
- `app/uninstalled` - Cleans up session data
- `app/scopes_update` - Updates session permissions

### Extension Development

The app uses a **workspace monorepo** pattern. Each extension has its own `package.json` and build process.

**Rust-based Functions** (cart-checkout-validation, cart-transformer, delivery-customization, payment-customization):
- Source in `src/*.rs`
- Built to WebAssembly via Cargo
- Configured in `shopify.extension.toml`
- Input queries in `src/*.graphql`

**UI Extensions** (checkout-ui):
- React JSX components
- Target Shopify checkout render points
- Configured in `shopify.extension.toml`

When developing extensions, changes trigger automatic rebuilds via `npm run dev`.

### Database

Prisma is configured with a singleton pattern in `app/db.server.ts`. The database stores:
- OAuth sessions for installed shops
- Access tokens, scopes, user details

To modify schema: edit `prisma/schema.prisma` → run `prisma migrate dev` → `prisma generate`

### GraphQL

GraphQL queries use Shopify Admin API 2025-10. Type hints are provided via:
- `.graphqlrc.ts` configuration
- `@shopify/api-codegen-preset`
- `@shopify/polaris-types` for Polaris components

### Navigation in Embedded Apps

This app runs embedded in Shopify's admin iframe. To avoid breaking sessions:
- Use `Link` from `react-router` or `@shopify/polaris` (NOT `<a>` tags)
- Use `useSubmit` from `react-router` for form submissions
- Use `redirect` from `authenticate.admin()`, NOT from `react-router`

## Shopify CLI Integration

The app relies heavily on Shopify CLI (`npm run dev`):
- Generates tunnel URLs
- Manages environment variables
- Handles OAuth flow locally
- Syncs extension configurations
- Triggers extension rebuilds

Always use `shopify app dev` rather than running Vite directly.

## Production Deployment

1. Build: `npm run build`
2. Deploy: `npm run deploy` (syncs extensions, updates app config)
3. Set `NODE_ENV=production`
4. Configure production database (consider PostgreSQL/MySQL over SQLite for scale)
5. Hosting options: Google Cloud Run, Fly.io, Render (see README)

## Common Gotchas

- **Database not found**: Run `npm run setup` to create Prisma database
- **Webhooks failing HMAC**: Only app-specific webhooks (in TOML) work; admin-created webhooks fail validation
- **"nbf" claim failed**: System clock out of sync; enable automatic time sync
- **Windows ARM Prisma**: Set `PRISMA_CLIENT_ENGINE_TYPE=binary` environment variable
