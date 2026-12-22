# Provider Terms Outreach & Compliance Switch Checklist

Client access to **MCP endpoints (`/mcp`)**, **raw/bulk data exports**, and **HybridAPI** is gated **OFF by default** (`DEFAULT_COMPLIANCE_FLAGS` in `src/server/lib/compliance.ts`) until written permission is received from both providers.

---

## 1. Email to DataForSEO

- **To**: `support@dataforseo.com` / Enterprise Sales
- **Subject**: Written Permission Inquiry — Multi-Tenant SEO SaaS + Hosted MCP Endpoints (BitSEO)

> Hello DataForSEO Team,
>
> We are launching **BitSEO**, a commercial multi-tenant SEO SaaS web application (built on the MIT-licensed OpenSEO codebase) serving freelancers, agencies, and businesses in Nigeria and internationally. Clients sign in to private workspaces to run keyword research, rank tracking, domain/backlink analysis, site audits, and reporting backed by our platform DataForSEO account.
>
> We reviewed your Terms of Service and FAQ regarding API resale and MCP servers and want to confirm compliance in writing before enabling affected features for paying clients:
>
> 1. **Multi-Tenant SaaS UI & Project Exports**: Please confirm whether displaying transformed/aggregated DataForSEO metrics inside our paid multi-tenant SaaS UI (including project-scoped CSV/report exports) is permitted under your standard terms, or whether a commercial addendum is required.
> 2. **Hosted MCP Endpoints (`/mcp`)**: Our application includes an authenticated Model Context Protocol server allowing paying workspace members to query their own project SEO data from AI assistants. We have **disabled client access to `/mcp` and raw exports** until we receive written approval or execute the appropriate agreement with DataForSEO. Could you share the requirements for enabling hosted MCP access?
>
> Best regards,
> `[Your Name]` — Founder, BitSEO (`support@bitseo.example`)

---

## 2. Email to HybridAPI (formerly YepAPI)

- **To**: HybridAPI Support / Legal (confirm address in HybridAPI dashboard)
- **Subject**: Commercial Multi-Tenant SaaS Usage Clarification — HybridAPI Terms (BitSEO)

> Hello HybridAPI Team,
>
> We are integrating **HybridAPI** as a backend SEO data provider for **BitSEO**, a commercial multi-tenant SaaS web application where paying clients run keyword research, SERP analysis, domain overviews, and backlink lookups inside our product UI (billed through our own subscription plans, without exposing your API keys or reselling raw API access).
>
> Your Terms of Service (`https://www.hybridapi.com/terms`) prohibit reselling "our service" and do not explicitly state whether displaying HybridAPI data inside a paid multi-tenant SaaS application is allowed. We are keeping **all client traffic disabled on HybridAPI** until we receive written confirmation.
>
> Could you confirm in writing:
>
> 1. Whether using our platform HybridAPI key to power a commercial multi-tenant SaaS web application (and project-scoped CSV exports) is permitted under your standard terms?
> 2. Whether any commercial addendum, attribution, or specific plan is required?
>
> Best regards,
> `[Your Name]` — Founder, BitSEO (`support@bitseo.example`)

---

## 3. Gated Surfaces Verification Checklist

- [ ] `clientMcpEnabled` = `false` by default (`src/server/lib/compliance.ts`)
- [ ] `clientRawExportsEnabled` = `false` by default (`src/server/lib/compliance.ts`, enforced in `aiVisibilityExport.ts`)
- [ ] `clientHybridApiEnabled` = `false` by default (`src/server/lib/compliance.ts`, enforced in `src/server/lib/providers/router.ts`)
- [ ] Re-verify HybridAPI per-call prices in HybridAPI dashboard before flipping `clientHybridApiEnabled` to `true`.
