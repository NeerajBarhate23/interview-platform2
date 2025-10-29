import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";

const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-5f0c8237/health", (c) => {
  return c.json({ status: "ok" });
});

// Sign up endpoint
app.post("/make-server-5f0c8237/signup", async (c) => {
  try {
    const { email, password, name } = await c.req.json();
    
    if (!email || !password || !name) {
      return c.json({ error: "Email, password, and name are required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true
    });

    if (error) {
      console.log(`Error creating user during signup: ${error.message}`);
      return c.json({ error: error.message }, 400);
    }

    return c.json({ user: data.user });
  } catch (error) {
    console.log(`Signup error: ${error}`);
    return c.json({ error: "Signup failed" }, 500);
  }
});

// Create interview session
app.post("/make-server-5f0c8237/sessions", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const { title } = await c.req.json();
    const sessionId = crypto.randomUUID();
    
    const session = {
      id: sessionId,
      title: title || "Untitled Interview",
      hostId: user.id,
      hostName: user.user_metadata?.name || user.email,
      createdAt: new Date().toISOString(),
      participants: [user.id],
      whiteboardAccess: [user.id], // Host has whiteboard access by default
      code: "// Write your code here\n",
      language: "javascript",
    };

    await kv.set(`session:${sessionId}`, JSON.stringify(session));
    await kv.set(`user:${user.id}:session`, sessionId);

    return c.json({ session });
  } catch (error) {
    console.log(`Error creating session: ${error}`);
    return c.json({ error: "Failed to create session" }, 500);
  }
});

// Get session details
app.get("/make-server-5f0c8237/sessions/:sessionId", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const sessionId = c.req.param('sessionId');
    const sessionData = await kv.get(`session:${sessionId}`);

    if (!sessionData) {
      return c.json({ error: "Session not found" }, 404);
    }

    const session = JSON.parse(sessionData);
    
    // Add user to participants if not already there
    if (!session.participants.includes(user.id)) {
      session.participants.push(user.id);
      await kv.set(`session:${sessionId}`, JSON.stringify(session));
    }

    return c.json({ session });
  } catch (error) {
    console.log(`Error getting session: ${error}`);
    return c.json({ error: "Failed to get session" }, 500);
  }
});

// Update whiteboard access
app.post("/make-server-5f0c8237/sessions/:sessionId/whiteboard-access", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const sessionId = c.req.param('sessionId');
    const { userId, hasAccess } = await c.req.json();
    
    const sessionData = await kv.get(`session:${sessionId}`);
    if (!sessionData) {
      return c.json({ error: "Session not found" }, 404);
    }

    const session = JSON.parse(sessionData);
    
    // Only host can modify access
    if (session.hostId !== user.id) {
      return c.json({ error: "Only host can modify whiteboard access" }, 403);
    }

    if (hasAccess && !session.whiteboardAccess.includes(userId)) {
      session.whiteboardAccess.push(userId);
    } else if (!hasAccess) {
      session.whiteboardAccess = session.whiteboardAccess.filter((id: string) => id !== userId);
    }

    await kv.set(`session:${sessionId}`, JSON.stringify(session));

    return c.json({ session });
  } catch (error) {
    console.log(`Error updating whiteboard access: ${error}`);
    return c.json({ error: "Failed to update whiteboard access" }, 500);
  }
});

// Update code
app.post("/make-server-5f0c8237/sessions/:sessionId/code", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const sessionId = c.req.param('sessionId');
    const { code, language } = await c.req.json();
    
    const sessionData = await kv.get(`session:${sessionId}`);
    if (!sessionData) {
      return c.json({ error: "Session not found" }, 404);
    }

    const session = JSON.parse(sessionData);
    session.code = code;
    if (language) {
      session.language = language;
    }

    await kv.set(`session:${sessionId}`, JSON.stringify(session));

    return c.json({ session });
  } catch (error) {
    console.log(`Error updating code: ${error}`);
    return c.json({ error: "Failed to update code" }, 500);
  }
});

// Update whiteboard data
app.post("/make-server-5f0c8237/sessions/:sessionId/whiteboard", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (!user?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const sessionId = c.req.param('sessionId');
    const { whiteboardData } = await c.req.json();
    
    const sessionData = await kv.get(`session:${sessionId}`);
    if (!sessionData) {
      return c.json({ error: "Session not found" }, 404);
    }

    const session = JSON.parse(sessionData);
    
    // Check if user has whiteboard access
    if (!session.whiteboardAccess.includes(user.id)) {
      return c.json({ error: "No whiteboard access" }, 403);
    }

    session.whiteboardData = whiteboardData;
    await kv.set(`session:${sessionId}`, JSON.stringify(session));

    return c.json({ session });
  } catch (error) {
    console.log(`Error updating whiteboard: ${error}`);
    return c.json({ error: "Failed to update whiteboard" }, 500);
  }
});

Deno.serve(app.fetch);
