import { withSupabase } from "npm:@supabase/server@1";

const TRIP_ID = "disneyland-paris-november";

export default {
  fetch: withSupabase({ auth: "user" }, async (request, ctx) => {
    if (request.method === "GET") {
      const { data, error } = await ctx.supabase
        .from("trip_data")
        .select("payload, updated_at")
        .eq("trip_id", TRIP_ID)
        .maybeSingle();

      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }

      return Response.json({
        payload: data?.payload ?? null,
        updated_at: data?.updated_at ?? null,
      });
    }

    if (request.method === "POST") {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
      }

      if (
        !body ||
        typeof body !== "object" ||
        !("payload" in body) ||
        !body.payload ||
        typeof body.payload !== "object" ||
        Array.isArray(body.payload)
      ) {
        return Response.json({ error: "A trip payload object is required." }, { status: 400 });
      }

      const serialized = JSON.stringify(body.payload);
      if (serialized.length > 1_000_000) {
        return Response.json({ error: "Trip data is too large." }, { status: 413 });
      }

      const { data, error } = await ctx.supabase
        .from("trip_data")
        .upsert(
          { trip_id: TRIP_ID, payload: body.payload },
          { onConflict: "trip_id" },
        )
        .select("updated_at")
        .single();

      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }

      return Response.json({ ok: true, updated_at: data.updated_at });
    }

    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "GET, POST" },
    });
  }),
};
