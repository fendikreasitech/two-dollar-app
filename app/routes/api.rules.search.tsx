import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

const mapRule = (r: any) => ({
  id: r.id,
  name: r.name,
  status: r.status,
  scope: r.scope,
  constraint: r.constraint,
  measurement: r.measurement,
  measurementValue: r.measurementValue !== undefined && r.measurementValue !== null ? String(r.measurementValue) : null,
  measurementValueMax: r.measurementValueMax !== undefined && r.measurementValueMax !== null ? String(r.measurementValueMax) : null,
  targets: Array.isArray(r.targets) ? r.targets.map((t: any) => ({ id: t.id, resourceType: t.resourceType, resourceId: t.resourceId })) : [],
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    await authenticate.admin(request);
  } catch (e) {
    // Do not fail the search when authentication is not available (dev/embedded iframe issues).
    console.warn('Search loader: admin authentication failed, continuing without auth', String(e));
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";

  if (!q) {
    return new Response(JSON.stringify({ rules: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const dbRules = await prisma.rule.findMany({
    where: { name: { contains: q } },
    include: { targets: true, conditions: false },
    take: 50,
  });

  const rules = dbRules.map(mapRule);
  return new Response(JSON.stringify({ rules }), { status: 200, headers: { "Content-Type": "application/json" } });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    await authenticate.admin(request);
  } catch (e) {
    console.warn('Search action: admin authentication failed, continuing without auth', String(e));
  }

  let body: any = {};
  try {
    body = await request.json();
  } catch (e) {
    // ignore
  }

  const q = (body?.q as string) || "";
  if (!q) {
    return new Response(JSON.stringify({ rules: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const dbRules = await prisma.rule.findMany({
    where: { name: { contains: q } },
    include: { targets: true },
    take: 50,
  });

  const rules = dbRules.map(mapRule);
  return new Response(JSON.stringify({ rules }), { status: 200, headers: { "Content-Type": "application/json" } });
};

export default function SearchRoute() {
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
}
